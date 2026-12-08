function test(source){
 const window={};const document={createElement(tag){return {tag,children:[],append(...v){this.children.push(...v)},setAttribute(k,v){this[k]=v}}}};
 new Function('window','document',source)(window,document);
 const assert=(condition,msg)=>{if(!condition)throw Error(msg)};
 const root=document.createElement('div');
 window.MushaDirect.contactLinks(root,{phone:'+263771234567',whatsapp:'+263771234567'});
 assert(root.children.length===2,'Two valid links expected');
 assert(root.children[0].href==='tel:+263771234567','Call link');
 assert(root.children[1].href==='https://wa.me/263771234567','WhatsApp link');
 assert(root.children[1].rel==='noopener noreferrer','External link safety');
 const invalid=document.createElement('div');
 window.MushaDirect.contactLinks(invalid,{phone:'javascript:alert(1)',whatsapp:'0771234567'});
 assert(invalid.children.length===0,'Invalid or local numbers rejected');
 window.MushaDirect.contactLinks(invalid,null);
 assert(invalid.children.length===0,'No consent means no links');
 return '6 contact link assertions passed';
}
const fs=require('node:fs');const path=require('node:path');console.log(test(fs.readFileSync(path.join(__dirname,'../assets/direct-requests.js'),'utf8')));
