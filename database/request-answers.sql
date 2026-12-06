-- Optional for requests from older clients. Structured answers contain fixed options only.
alter table public.jobs add column service_answers jsonb not null default '{}'::jsonb;

create function private.valid_service_answers(service text, answers jsonb) returns boolean
language sql immutable security invoker set search_path='' as $$
  select case
    when jsonb_typeof(answers) <> 'object' then false
    when answers = '{}'::jsonb then true
    when service is null or service not in ('bathroom-renovation','group-plumbing-and-drainage','bathroom-plumbing','kitchen-plumbing') then false
    else not exists (
      select from jsonb_each_text(answers) answer
      where not coalesce(case answer.key
        when 'property_type' then answer.value in ('House','Flat or townhouse','Business premises','Other property','Not sure')
        when 'materials' then (service='bathroom-renovation' or answers->>'plumbing_work' in ('Replace an existing fitting','Install something new'))
          and answer.value in ('I want the professional to supply them','I already have the materials','Let’s decide together')
        when 'bathroom_type' then service='bathroom-renovation'
          and answer.value in ('Shared bathroom','En-suite bathroom','Guest toilet','More than one bathroom','Not sure')
        when 'bathroom_plans' then service='bathroom-renovation'
          and answer.value in ('I have plans','I have a rough idea','I need help with the design')
        when 'plumbing_changes' then service='bathroom-renovation'
          and answer.value in ('Yes','No','I’d like the professional to advise')
        when 'fittings' then service='bathroom-renovation' and answers->>'plumbing_changes'='Yes'
          and answer.value in ('Basin','Toilet','Bath or shower','Several fittings','Not sure')
        when 'plumbing_work' then service<>'bathroom-renovation'
          and answer.value in ('Fix a problem','Replace an existing fitting','Install something new','I need advice')
        when 'plumbing_fixture' then service<>'bathroom-renovation'
          and answer.value in ('Pipes or drainage','Tap or basin','Toilet','Bath or shower','Geyser or water supply','Several items','Something else')
        else false
      end,false)
    )
  end
$$;
revoke all on function private.valid_service_answers(text,jsonb) from public,anon;
grant execute on function private.valid_service_answers(text,jsonb) to authenticated;
alter table public.jobs add constraint valid_service_request_answers
  check(private.valid_service_answers(service_slug,service_answers));
