// Normalize all generated marketplace headers before Amplify publishes the static site.
const fs = require('node:fs');
const path = require('node:path');
const root = process.cwd();
const template = fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<header\b[\s\S]*?<\/header>/i)[0];
let changed=0,checked=0;
function walk(dir){for(const ent of fs.readdirSync(dir,{withFileTypes:true})){if(ent.name.startsWith('.')||ent.name==='node_modules')continue;const file=path.join(dir,ent.name);if(ent.isDirectory()){walk(file);continue;}if(!ent.name.endsWith('.html'))continue;const rel=path.relative(root,file).split(path.sep).join('/');checked++;if(rel==='index.html'||rel==='account/index.html'||rel.startsWith('dashboard/'))continue;let html=fs.readFileSync(file,'utf8');if(!html.includes('assets/style.css')||!/<body[^>]*>\s*<header\b/i.test(html)||/<header[^>]*class=["']home-header["']/i.test(html))continue;let header=template;if(rel==='request/index.html')header=header.replace('<a href="/account/">','<a href="/dashboard/customer/">My requests</a>\n    <a href="/account/">');html=html.replace(/(<body[^>]*>\s*)<header\b[\s\S]*?<\/header>/i,(_,body)=>body+header);if(!html.includes('/assets/home-navigation.js'))html=html.replace(/<\/head>/i,'<script defer src="/assets/home-navigation.js"></script></head>');fs.writeFileSync(file,html);changed++;}}walk(root);console.log('Navigation: checked '+checked+' HTML files; normalized '+changed+' legacy headers');

// Keep the brand icon consistent on every generated page, including dashboards.
// Run independently of header normalization, which deliberately skips some pages.
const siteIcon='<link rel="icon" type="image/webp" sizes="512x512" href="/assets/logo.webp">';
let iconCount=0;
function normalizeIcons(dir){
  for(const ent of fs.readdirSync(dir,{withFileTypes:true})){
    if(ent.name.startsWith('.')||ent.name==='node_modules')continue;
    const file=path.join(dir,ent.name);
    if(ent.isDirectory()){normalizeIcons(file);continue;}
    if(!ent.name.endsWith('.html'))continue;
    const html=fs.readFileSync(file,'utf8');
    if(!/<\/head>/i.test(html))continue;
    const next=html.replace(/<link\b[^>]*\brel\s*=\s*(?:"(?:shortcut\s+)?icon"|'(?:shortcut\s+)?icon'|icon(?=\s|\/?>))[^>]*>\s*/gi,'')
      .replace(/<\/head>/i,siteIcon+'</head>');
    if(next!==html){fs.writeFileSync(file,next);iconCount++;}
  }
}
normalizeIcons(root);
console.log('MushaPros favicon: updated '+iconCount+' HTML files');
