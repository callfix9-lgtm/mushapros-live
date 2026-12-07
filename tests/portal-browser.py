"""Chromium dashboard regression checks with an isolated Supabase HTTP fixture.

Run from the repository root. Requires Python Playwright and a local copy of
the Supabase 2.49.4 browser bundle. No requests are sent to the real Supabase.
"""
import base64
import functools
import json
import os
import re
import threading
import time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect, sync_playwright

UID = "10000000-0000-0000-0000-000000000001"
PRO = "10000000-0000-0000-0000-000000000002"
JOB = "10000000-0000-0000-0000-000000000003"
OTHER = "10000000-0000-0000-0000-000000000004"
QUOTE = "10000000-0000-0000-0000-000000000005"
THREAD = "10000000-0000-0000-0000-000000000006"
NOW = "2026-12-07T00:00:00Z"
KEY = "sb-yezxymvgvxcvmmerizww-auth-token"
CDN = Path(os.environ["MUSHA_SUPABASE_BUNDLE"])
WIDTHS = [320, 375, 390, 768, 1024, 1440]


class StaticHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def user(role):
    return {"id": UID, "aud": "authenticated", "email": "fixture@example.test",
            "email_confirmed_at": NOW, "user_metadata": {"account_type": role}, "app_metadata": {}}


def session(role):
    encode = lambda obj: base64.urlsafe_b64encode(json.dumps(obj).encode()).decode().rstrip("=")
    expiry = int(time.time()) + 3600
    token = ".".join([encode({"alg": "HS256"}), encode({"exp": expiry, "sub": UID}), "fixture"])
    return {"access_token": token, "refresh_token": "fixture", "expires_at": expiry,
            "expires_in": 3600, "token_type": "bearer", "user": user(role)}


class Fixture:
    def __init__(self, account="customer", staff=None):
        self.account, self.staff = account, staff
        self.customer_status = "open"
        self.claimed = False
        self.quoted = False
        self.messages = []
        self.submissions = []
        self.read = None
        self.staff_reads = []
        self.staff_actions = []
        self.fail_jobs = False

    def handle(self, route):
        request = route.request
        url = urlsplit(request.url)
        path = url.path
        if url.hostname == "cdn.jsdelivr.net":
            return route.fulfill(path=CDN, content_type="application/javascript")
        if not url.hostname.endswith(".supabase.co"):
            return route.abort()
        headers = {"Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*",
                   "Access-Control-Allow-Methods": "GET,POST,PATCH,DELETE,OPTIONS"}
        if request.method == "OPTIONS":
            return route.fulfill(status=204, headers=headers)
        if path.startswith("/storage/"):
            return route.fulfill(status=404, headers=headers, json={"message": "No image in fixture"})
        status, data = self.dispatch(path, request.method, parse_qs(url.query), request.post_data_json)
        if data is None and status == 204:
            return route.fulfill(status=status, headers=headers)
        return route.fulfill(status=status, headers=headers, json=data)

    def dispatch(self, path, method, query, payload):
        if path == "/auth/v1/user":
            return 200, user(self.account)
        if path == "/auth/v1/logout":
            return 204, None
        if path == "/auth/v1/token":
            return 200, session(self.account)
        name = path.split("/")[-1]
        if "/rpc/" in path:
            if name == "portal_staff_role":
                return 200, self.staff
            if name == "portal_staff_read":
                section = payload["section"]
                self.staff_reads.append(section)
                if section == "overview":
                    return 200, {"open_jobs": 1, "payments_pending": 0}
                if section == "applications":
                    return 200, [{"id": PRO, "business_name": "Fixture Business", "city": "Harare",
                                  "status": "pending", "created_at": NOW}] if not self.staff_actions else []
                return 200, []
            if name == "portal_staff_action":
                self.staff_actions.append(payload)
                return 204, None
            if name == "claim_market_lead":
                self.claimed = True
                return 200, 1
            if name == "select_market_quote":
                self.customer_status = "assigned"
                return 204, None
            if name == "complete_market_job":
                self.customer_status = "completed"
                return 204, None
            if name == "market_workspace":
                action = payload["action"]
                if action == "threads":
                    return 200, [{"id": THREAD, "job_id": JOB, "professional_id": PRO,
                                  "business_name": "Fixture Business"}]
                if action == "pin":
                    return 200, {"pin_supplied": False}
                if action == "directory":
                    return 200, [{"id": PRO, "business_name": "Fixture Business", "city": "Harare",
                                  "services": ["Cleaning"], "about": "Fixture profile"}]
            return 200, None
        if name == "profiles":
            return 200, {"full_name": "Fixture Name", "phone": "+263712345678"}
        if name == "professionals":
            return 200, [{"id": PRO, "business_name": "Fixture Business", "status": "approved", "created_at": NOW}]
        if name == "business_applications":
            return 200, {"services": ["Cleaning"], "city": "Harare", "coverage": "Harare", "work_mode": "local"}
        if name == "credit_wallets":
            return 200, {"balance": 6}
        if name == "notifications":
            if method == "PATCH":
                self.read = payload["read_at"]
                return 204, None
            return 200, [{"id": OTHER, "title": "Fixture update", "body": "A quotation is available.",
                          "created_at": NOW, "read_at": self.read}]
        if name == "jobs":
            if self.fail_jobs:
                return 503, {"message": "Fixture outage"}
            if method == "POST":
                self.submissions.append(payload)
                return 201, {"id": payload["id"]}
            lead = {"id": JOB, "title": "Cleaning", "service_slug": "house-cleaning", "town_slug": "harare-harare-harare",
                    "created_at": NOW, "status": self.customer_status if self.account == "customer" else "open",
                    "urgency": "Flexible", "budget_usd": 40, "claimed_count": int(self.claimed),
                    "work_mode": "local", "description": "Clean the living room and bathroom"}
            if "assigned_professional_id" in query:
                return 200, [{**lead, "status": "completed"}]
            return 200, [lead]
        if name == "quotes":
            if method == "POST":
                self.quoted = True
                return 201, None
            if self.account == "customer" or self.quoted:
                return 200, [{"id": QUOTE, "job_id": JOB, "amount": 38, "status": "submitted",
                              "message": "Cleaning and supplies", "professionals": {"business_name": "Fixture Business"}}]
        if name == "lead_claims" and self.claimed:
            return 200, [{"job_id": JOB}]
        if name == "conversations":
            return 200, [{"id": THREAD, "created_at": NOW, "jobs": {"title": "Cleaning"},
                          "professionals": {"business_name": "Fixture Business"}}]
        if name == "messages":
            if method == "POST":
                self.messages.append({**payload, "created_at": NOW})
                return 201, None
            return 200, self.messages
        return 200, []


def context(browser, origin, fixture, authenticated=True):
    ctx = browser.new_context(reduced_motion="reduce")
    ctx.set_default_timeout(8000)
    ctx.set_default_navigation_timeout(10000)
    if authenticated:
        ctx.add_init_script(f"""if (!sessionStorage.getItem('fixture-auth-seeded')) {{
            localStorage.setItem({json.dumps(KEY)}, {json.dumps(json.dumps(session(fixture.account)))});
            sessionStorage.setItem('fixture-auth-seeded','1');
        }}""")
    ctx.route("https://**/*", fixture.handle)
    ctx.route_web_socket("wss://**/*", lambda _socket: None)
    return ctx


def check_layout(page, origin, route, heading):
    page.goto(origin + route)
    expect(page.get_by_role("heading", name=heading, exact=True, level=1)).to_be_visible()
    for width in WIDTHS:
        page.set_viewport_size({"width": width, "height": 800})
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (route, width)
    links = page.locator("a[href]").evaluate_all("(links) => links.map(link => link.href)")
    for href in links:
        if not href.startswith(origin):
            continue
        path = Path(urlsplit(href).path.lstrip("/"))
        assert path.is_file() or (path / "index.html").is_file(), (route, href)


def click_continue(page):
    page.get_by_role("button", name="Continue", exact=True).click()


def run(origin):
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.getenv("CHROMIUM_BIN", "/usr/bin/chromium"),
                                             args=["--no-sandbox"])
        errors = []
        print("Checking customer pages and workflows", flush=True)
        customer = Fixture()
        ctx = context(browser, origin, customer)
        page = ctx.new_page()
        page.on("pageerror", lambda error: errors.append(str(error)))
        for sub, heading in [("", "Your dashboard"), ("requests/", "My requests"), ("messages/", "Messages"),
                             ("notifications/", "Notifications"), ("settings/", "Settings")]:
            check_layout(page, origin, "/dashboard/customer/" + sub, heading)
        page.set_viewport_size({"width": 320, "height": 800})
        menu = page.get_by_role("button", name="Menu")
        menu.click()
        expect(menu).to_have_attribute("aria-expanded", "true")
        page.keyboard.press("Escape")
        expect(menu).to_have_attribute("aria-expanded", "false")
        page.get_by_role("button", name="Change name").click()
        page.get_by_label("What name should we use?").fill("Edited name")
        page.get_by_role("button", name="Save name").click()
        expect(page.get_by_text("Name updated.")).to_be_visible()
        page.goto(origin + "/dashboard/customer/notifications/")
        page.get_by_role("button", name="Mark as read").click()
        expect(page.get_by_text("Read", exact=True)).to_be_visible()
        assert customer.read
        page.goto(origin + "/dashboard/customer/messages/")
        page.get_by_text("Cleaning · Fixture Business", exact=False).click()
        page.get_by_label("Message", exact=True).fill("A fixture message")
        page.get_by_role("button", name="Send message").click()
        expect(page.get_by_text("You: A fixture message")).to_be_visible()
        page.goto(origin + "/dashboard/customer/requests/#job-" + JOB)
        page.get_by_role("button", name="Select this professional").click()
        expect(page.get_by_text("Professional selected", exact=True)).to_be_visible()
        page.get_by_role("button", name="Mark work complete").click()
        page.get_by_role("button", name="Completed", exact=True).click()
        expect(page.get_by_role("heading", name="Cleaning", exact=True)).to_be_visible()
        customer.fail_jobs = True
        page.goto(origin + "/dashboard/customer/requests/")
        expect(page.get_by_text("Requests could not be loaded.")).to_be_visible()
        customer.fail_jobs = False

        print("Checking request wizard and reconnect", flush=True)
        check_layout(page, origin, "/request/?service=house-cleaning&location=harare-harare-harare", "What service do you need?")
        click_continue(page)
        expect(page.get_by_role("heading", name="Where do you need the service?")).to_be_visible()
        click_continue(page)
        expect(page.get_by_role("heading", name="What needs to be done?")).to_be_visible()
        page.locator("#answer").fill("Clean the kitchen")
        page.reload()
        expect(page.locator("#answer")).to_have_value("Clean the kitchen")
        click_continue(page)
        page.locator("#answer").select_option("Flexible")
        click_continue(page)
        page.locator("#answer").fill("40")
        click_continue(page)
        expect(page.get_by_role("heading", name="What is your full name?")).to_be_visible()
        click_continue(page)
        expect(page.get_by_role("heading", name="What is your telephone number?")).to_be_visible()
        click_continue(page)
        page.locator("#contact-answer").select_option("none")
        click_continue(page)
        click_continue(page)
        expect(page.get_by_role("heading", name="Review your request")).to_be_visible()
        page.evaluate("Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>false}); dispatchEvent(new Event('offline'))")
        expect(page.get_by_text("Offline", exact=True)).to_be_visible()
        page.get_by_role("button", name="Submit free request").click()
        expect(page.get_by_text("Your draft is saved",exact=False)).to_be_visible()
        page.evaluate("delete navigator.onLine; dispatchEvent(new Event('online'))")
        page.get_by_role("button", name="Submit free request").click()
        expect(page.get_by_role("heading", name="Request submitted")).to_be_visible()
        assert customer.submissions[0]["description"] == "Clean the kitchen"
        page.goto(origin + "/dashboard/staff/")
        expect(page.get_by_role("heading",name="Access restricted")).to_be_visible()
        assert not customer.staff_reads
        ctx.close()

        print("Checking professional pages and workflows", flush=True)
        pro = Fixture("pro")
        ctx = context(browser, origin, pro)
        page = ctx.new_page()
        page.on("pageerror", lambda error: errors.append(str(error)))
        for sub, heading in [("", "Welcome, Fixture."), ("profile/", "Business profile"), ("messages/", "Messages"),
            ("notifications/", "Notifications"), ("tools/requests/", "Leads"), ("tools/jobs/", "Jobs"),
            ("tools/credits/", "Credit wallet"), ("tools/estimator/", "Job estimator"), ("tools/settings/", "Business settings")]:
            check_layout(page, origin, "/dashboard/pro/" + sub, heading)
        page.goto(origin + "/dashboard/pro/tools/requests/")
        page.get_by_role("button", name="Claim lead free").click()
        expect(page.get_by_text("4 of 5 slots available")).to_be_visible()
        page.get_by_label("Quotation in US dollars").fill("38")
        page.get_by_label("What does your price include?").fill("Cleaning and supplies")
        page.get_by_role("button", name="All leads").click()
        expect(page.get_by_label("What does your price include?")).to_have_value("Cleaning and supplies")
        page.get_by_role("button", name="Send quotation").click()
        page.get_by_role("button", name="Quotations", exact=True).click()
        expect(page.get_by_text("Your quotation", exact=False)).to_be_visible()
        assert pro.claimed and pro.quoted
        page.get_by_role("button", name="Sign out").click()
        expect(page).to_have_url(re.compile(r"/account/\?.*role=pro"))
        assert page.evaluate(f"localStorage.getItem({json.dumps(KEY)})") is None
        ctx.close()

        print("Checking staff role views", flush=True)
        for role, allowed, denied in [
            ("super_admin", "payments", None), ("admin","applications","payments"),
            ("support","unanswered","permissions"), ("finance","payments","customers")
        ]:
            staff = Fixture(staff=role)
            ctx = context(browser, origin, staff)
            page = ctx.new_page()
            page.on("pageerror", lambda error: errors.append(str(error)))
            check_layout(page, origin, "/dashboard/staff/", "Overview")
            headings = {"payments":"Payments & proofs","applications":"Business approvals","unanswered":"Unanswered requests"}
            check_layout(page, origin, "/dashboard/staff/?section="+allowed, headings[allowed])
            if role == "super_admin":
                for section, heading in [
                    ("customers","Customers"), ("professionals","Professionals"), ("requests","Job monitoring"),
                    ("unanswered","Unanswered requests"), ("quotes","Quotations"), ("credits","Credit transactions"),
                    ("reports","Reporting"), ("permissions","Staff permissions"), ("audit","Audit log"), ("settings","Settings")
                ]:
                    check_layout(page, origin, "/dashboard/staff/?section="+section, heading)
            if role == "admin":
                page.locator(".staff-record summary").click()
                page.get_by_label("Action", exact=True).select_option("approved")
                page.get_by_role("button", name="Save decision").click()
                expect(page.get_by_text("No records found.")).to_be_visible()
                assert staff.staff_actions[0]["decision"] == "approved"
            if denied:
                page.goto(origin + "/dashboard/staff/?section=" + denied)
                expect(page.get_by_role("heading",name="Access restricted")).to_be_visible()
                assert denied not in staff.staff_reads
            ctx.close()

        ctx = context(browser, origin, Fixture(), authenticated=False)
        page = ctx.new_page()
        page.goto(origin + "/dashboard/customer/messages/")
        expect(page).to_have_url(re.compile(r"/account/\?.*next="))
        page.goto(origin + "/dashboard/staff/")
        expect(page.get_by_role("heading",name="Staff sign-in")).to_be_visible()
        page.get_by_label("Email",exact=True).fill("fixture@example.test")
        page.get_by_label("Password",exact=True).fill("fixture-password")
        page.get_by_role("button",name="Sign in",exact=True).click()
        expect(page.get_by_role("heading",name="Access restricted")).to_be_visible()
        ctx.close()
        browser.close()
        assert not errors, errors
        print("Portal Chromium checks passed at", WIDTHS)


if __name__ == "__main__":
    handler = functools.partial(StaticHandler, directory=Path.cwd())
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        run(f"http://127.0.0.1:{server.server_port}")
