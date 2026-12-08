<?php
defined('ABSPATH') || exit;
function mpol_available(){return function_exists('mpdb_t')&&function_exists('mpdb_count');}
function mpol_file($base,$path){$base=realpath($base);if(!$base)return false;$f=realpath($base.'/'.$path);return $f&&is_file($f)&&str_starts_with($f,$base.DIRECTORY_SEPARATOR)?$f:false;}
function mpol_out($body,$mime='text/html; charset=UTF-8',$status=200,$private=false,$index=false){status_header($status);header('Content-Type: '.$mime);header('X-Content-Type-Options: nosniff');if($private){nocache_headers();}else{header('Cache-Control: public, max-age=60');}if(str_starts_with($mime,'text/html')&&!$index)header('X-Robots-Tag: noindex, follow',true);if(($_SERVER['REQUEST_METHOD']??'GET')!=='HEAD')echo $body;exit;}
function mpol_json($data){return wp_json_encode($data,JSON_HEX_TAG|JSON_HEX_AMP|JSON_HEX_APOS|JSON_HEX_QUOT|JSON_UNESCAPED_UNICODE);}
function mpol_catalog(){
 global $wpdb;if(!mpol_available())mpol_out('/* Local database not available */','application/javascript; charset=UTF-8',503);
 $s=$wpdb->get_results('SELECT slug,name,category FROM '.mpdb_t('services').' ORDER BY name',ARRAY_A);
 $a=$wpdb->get_results('SELECT slug,name,province,district,kind AS type,lat AS latitude,lng AS longitude FROM '.mpdb_t('areas').' ORDER BY name',ARRAY_A);
 foreach($a as &$row){$row['latitude']=$row['latitude']!==null?(float)$row['latitude']:null;$row['longitude']=$row['longitude']!==null?(float)$row['longitude']:null;}unset($row);
 mpol_out('window.services='.mpol_json($s).';window.places='.mpol_json($a).';','application/javascript; charset=UTF-8');
}
function mpol_layout($title,$body,$index=false){
 $nav='<header class="home-header"><a class="home-brand" href="/"><img src="/assets/logo.webp" width="38" height="38" alt=""><span>MushaPros</span></a><nav class="home-navigation" id="home-navigation"><a href="/services/">Services</a><a href="/locations/">Locations</a><a href="/pricing/">Pricing</a><a href="/pro/">Join as a Pro</a><a href="/account/">Log in / Sign up</a></nav><a class="home-request" href="/request/">Find a Pro</a><button type="button" class="home-menu-toggle" aria-expanded="false" aria-controls="home-navigation" hidden><span class="home-menu-icon" aria-hidden="true"></span><span>Menu</span></button></header>';
 return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'.esc_html($title).' | MushaPros</title><meta name="robots" content="'.($index?'index,follow':'noindex,follow').'"><link rel="stylesheet" href="/assets/style.css"><script defer src="/assets/home-navigation.js"></script></head><body>'.$nav.'<main>'.$body.'</main><footer><div><strong>MushaPros</strong><p>Born in Zimbabwe. Built for Zimbabweans.</p><p>© '.gmdate('Y').' MushaPros</p></div><img alt="Zimbabwe" class="footer-flag" width="24" height="12" src="/assets/flag.png"></footer></body></html>';
}
function mpol_notfound(){mpol_out(mpol_layout('Page not found','<h1>Page not found</h1><p>Explore <a href="/services/">services</a> or <a href="/locations/">locations</a>.</p>'), 'text/html; charset=UTF-8',404);}
function mpol_service_img($cat){$slug=sanitize_title($cat);$f='category-'.$slug.'.svg';if(mpol_file(get_template_directory(),'assets/'.$f))return '/assets/'.$f;$map=['plumbing-and-drainage'=>'1585704032915.svg','tutoring-and-education'=>'1503676260728.svg','it-and-software-development'=>'1498050108023.svg'];return '/assets/'.($map[$slug]??'general.svg');}
function mpol_service_card($name,$url,$img){return '<a class="visual-card" href="'.esc_url($url).'"><img class="editorial-photo" loading="lazy" src="'.esc_url($img).'" alt=""><div class="inner"><h3>'.esc_html($name).'</h3><small>EXPLORE →</small></div></a>';}
function mpol_local($area,$service){global $wpdb;if(!mpol_available())mpol_out(mpol_layout('Database unavailable','<h1>Catalogue temporarily unavailable</h1>'),'text/html; charset=UTF-8',503);
 $p=mpdb_t('pages');$s=mpdb_t('services');$a=mpdb_t('areas');
 $r=$wpdb->get_row($wpdb->prepare("SELECT s.name service,s.slug service_slug,s.category,a.name area,a.slug area_slug,a.province,a.district,p.editorial,p.index_approved FROM $p p JOIN $s s ON s.id=p.service_id JOIN $a a ON a.id=p.area_id WHERE a.slug=%s AND s.slug=%s",$area,$service));
 if(!$r)mpol_notfound();
 $title=$r->service.' in '.$r->area;$where=implode(', ',array_unique(array_filter([$r->area,$r->district,$r->province])));
 $cta='/request/?'.http_build_query(['service'=>$r->service_slug,'location'=>$r->area_slug]);
 $button='<a class="button" href="'.esc_url($cta).'">Request and compare quotes →</a>';
 $related=$wpdb->get_results($wpdb->prepare("SELECT s.name,s.slug FROM $p p JOIN $s s ON s.id=p.service_id JOIN $a a ON a.id=p.area_id WHERE a.slug=%s AND s.category=%s AND s.slug<>%s ORDER BY s.name LIMIT 6",$area,$r->category,$service));
 $cards='';foreach($related as $item)$cards.=mpol_service_card($item->name,'/local/'.$area.'/'.$item->slug.'/',mpol_service_img($r->category));
 $editorial=trim((string)$r->editorial);
 $body='<p class="crumb"><a href="/">Home</a> / <a href="/services/">Services</a> / '.esc_html($r->category).' / '.esc_html($r->area).'</p><section class="hero"><div><small>CONNECT. COMPARE. CHOOSE.</small><h1>'.esc_html($title).'</h1><p>Describe your requirements for '.esc_html(strtolower($r->service)).' in '.esc_html($where).'. Compare up to five quotations, subject to professional availability.</p>'.$button.'<p class="muted">Free quotation requests. No obligation to hire.</p></div><img class="photo" loading="lazy" alt="" src="'.esc_url(mpol_service_img($r->category)).'"></section><div class="content"><article><section class="copy"><h2>Plan your request</h2>'.($editorial?wp_kses_post($editorial):'<p>Describe the work, location, timing and expected outcome. Ask professionals for an itemised quotation and confirm relevant qualifications before accepting.</p>').'</section><h2>Related services in '.esc_html($r->area).'</h2><div class="service-grid">'.$cards.'</div><h2>How it works</h2><div class="steps grid"><div><b>01</b><h3>Describe your job</h3><p>Share the relevant details.</p></div><div><b>02</b><h3>Compare quotes</h3><p>Up to five interested professionals may respond.</p></div><div><b>03</b><h3>Choose a professional</h3><p>Agree scope and terms directly.</p></div></div><h2>Frequently asked questions</h2><details><summary>Will I receive five quotations?</summary><p>Responses depend on available professionals. Five responses are not guaranteed.</p></details><details><summary>What affects pricing?</summary><p>Scope, materials, availability and timing affect quotations. Request an itemised quote.</p></details></article><aside class="aside"><h3>'.esc_html($r->service).'</h3><p>One request. Up to five quotes.</p>'.$button.'</aside></div>';
 $index=(bool)$r->index_approved&&$editorial!=='';mpol_out(mpol_layout($title,$body,$index),'text/html; charset=UTF-8',200,false,$index);
}
function mpol_directory($kind,$slug=''){global $wpdb;if(!mpol_available())mpol_notfound();$s=mpdb_t('services');$a=mpdb_t('areas');$p=mpdb_t('pages');$q=isset($_GET['q'])?sanitize_text_field(wp_unslash($_GET['q'])):'';$q=substr($q,0,100);$page=max(1,min(10000,absint($_GET['pg']??1)));$offset=($page-1)*48;$body='';$base='/'.$kind.'/'.($slug?$slug.'/':'');
 if($kind==='services'&&!$slug){$rows=$wpdb->get_results("SELECT category,COUNT(*) n FROM $s GROUP BY category ORDER BY category");$title='All service categories';$body='<div class="grid">';foreach($rows as $r)$body.=mpol_service_card($r->category.' · '.$r->n.' services','/services/'.sanitize_title($r->category).'/',mpol_service_img($r->category));$body.='</div>';mpol_out(mpol_layout($title,'<section class="block"><h1>'.$title.'</h1>'.$body.'</section>'));}
 if($kind==='services'){$category=null;foreach($wpdb->get_col("SELECT DISTINCT category FROM $s") as $c)if(sanitize_title($c)===$slug){$category=$c;break;}if(!$category)mpol_notfound();$title=$category;$rows=$wpdb->get_results($wpdb->prepare("SELECT slug,name,category FROM $s WHERE category=%s AND name LIKE %s ORDER BY name LIMIT 49 OFFSET %d",$category,'%'.$wpdb->esc_like($q).'%',$offset));$href=fn($r)=>'/service/'.$r->slug.'/';}
 elseif($kind==='locations'&&!$slug){$title='Find services across Zimbabwe';$rows=$wpdb->get_results($wpdb->prepare("SELECT slug,name,province FROM $a WHERE CONCAT(name,' ',province,' ',district) LIKE %s ORDER BY name,slug LIMIT 49 OFFSET %d",'%'.$wpdb->esc_like($q).'%',$offset));$href=fn($r)=>'/locations/'.$r->slug.'/';}
 elseif($kind==='locations'){$area=$wpdb->get_row($wpdb->prepare("SELECT id,name,slug,province FROM $a WHERE slug=%s",$slug));if(!$area)mpol_notfound();$title='Services in '.$area->name;$rows=$wpdb->get_results($wpdb->prepare("SELECT s.slug,s.name,s.category FROM $p p JOIN $s s ON s.id=p.service_id WHERE p.area_id=%d AND s.name LIKE %s ORDER BY s.name LIMIT 49 OFFSET %d",$area->id,'%'.$wpdb->esc_like($q).'%',$offset));$href=fn($r)=>'/local/'.$area->slug.'/'.$r->slug.'/';}
 else{$service=$wpdb->get_row($wpdb->prepare("SELECT id,name,slug,category FROM $s WHERE slug=%s",$slug));if(!$service)mpol_notfound();$title=$service->name;$body='<p>Find a professional and compare quotations.</p><a class="button" href="'.esc_url('/request/?service='.$service->slug).'">Request quotes →</a>';$rows=$wpdb->get_results($wpdb->prepare("SELECT a.slug,a.name,a.province FROM $p p JOIN $a a ON a.id=p.area_id WHERE p.service_id=%d AND CONCAT(a.name,' ',a.province) LIKE %s ORDER BY a.name,a.slug LIMIT 49 OFFSET %d",$service->id,'%'.$wpdb->esc_like($q).'%',$offset));$href=fn($r)=>'/local/'.$r->slug.'/'.$service->slug.'/';}
 $body.='<form class="hero-search" method="get"><label for="directory-search">Search this directory</label><div><input id="directory-search" name="q" value="'.esc_attr($q).'"><button>Search</button></div></form><div class="grid">';foreach(array_slice($rows,0,48) as $r)$body.=mpol_service_card($r->name.(isset($r->province)&&$r->province?' · '.$r->province:''),$href($r),mpol_service_img($r->category??($service->category??'')));$body.='</div>';if(!$rows)$body.='<p>No matching records. Try another search.</p>';$body.='<div class="actions">';if($page>1)$body.='<a class="button" href="'.esc_url(add_query_arg(['q'=>$q,'pg'=>$page-1],$base)).'">Previous</a>';if(count($rows)>48)$body.='<a class="button" href="'.esc_url(add_query_arg(['q'=>$q,'pg'=>$page+1],$base)).'">Next page</a>';$body.='</div>';mpol_out(mpol_layout($title,'<section class="block"><h1>'.esc_html($title).'</h1>'.$body.'</section>'));
}
function mpol_preview($path){$role=str_starts_with($path,'dashboard/pro')||$path==='pro'?'business':'customer';$title=$path==='request'?'Request a service':($path==='account'?'Secure account':($role==='business'?'Business dashboard':'Customer dashboard'));mpol_out(mpol_layout($title,'<section class="block panel"><h1>'.esc_html($title).'</h1><p>The original marketplace is being connected to the local WordPress database. Account access and live submissions are not enabled yet.</p><p><a class="button" href="/services/">Explore services</a></p></section>'),'text/html; charset=UTF-8',200,true);}
add_action('template_redirect',function(){
 if(is_admin()||wp_doing_ajax()||is_feed()||!in_array($_SERVER['REQUEST_METHOD']??'GET',['GET','HEAD'],true))return;
 $raw=wp_parse_url($_SERVER['REQUEST_URI']??'/',PHP_URL_PATH);if(!is_string($raw)||str_contains($raw,'%')||str_contains($raw,'..'))return;
 $path=trim($raw,'/');$path=preg_replace('~(?:^|/)index\\.html$~','',$path);
 if(!preg_match('~^[a-zA-Z0-9_./-]*$~D',$path))return;
 if($path==='assets/catalog.js'){mpol_catalog();}
 if(str_starts_with($path,'assets/')){
  $ext=strtolower(pathinfo($path,PATHINFO_EXTENSION));$mimes=['js'=>'application/javascript; charset=UTF-8','css'=>'text/css; charset=UTF-8','json'=>'application/json; charset=UTF-8','svg'=>'image/svg+xml','png'=>'image/png','jpg'=>'image/jpeg','jpeg'=>'image/jpeg','webp'=>'image/webp','gif'=>'image/gif','ico'=>'image/x-icon','woff'=>'font/woff','woff2'=>'font/woff2','ttf'=>'font/ttf','webmanifest'=>'application/manifest+json'];if(!isset($mimes[$ext]))return;
  if(preg_match('~^assets/maps/zimbabwe/[a-zA-Z0-9_-]+\\.json$~D',$path))$f=mpol_file(WP_PLUGIN_DIR.'/mushapros-database',$path);else $f=mpol_file(get_template_directory(),$path);
  if(!$f)mpol_out('Not found','text/plain; charset=UTF-8',404);
  mpol_out(file_get_contents($f),$mimes[$ext]);
 }
 if(preg_match('~^local/([a-z0-9-]+)/([a-z0-9-]+)$~D',$path,$m))mpol_local($m[1],$m[2]);
 if(str_starts_with($path,'local/'))mpol_notfound();
 if(preg_match('~^(services|locations)(?:/([a-z0-9-]+))?$~D',$path,$m))mpol_directory($m[1],$m[2]??'');
 if(preg_match('~^service/([a-z0-9-]+)$~D',$path,$m))mpol_directory('service',$m[1]);
 if($path==='dashboard/staff'){wp_safe_redirect(admin_url('admin.php?page=mpdb-viewer'));exit;}
 if(preg_match('~^(account|request|dashboard|customer|quotes)(?:/|$)~D',$path)){
  if(function_exists('mpweb_render_route')&&mpweb_render_route($path))exit;
  mpol_preview($path);
 }
 if($path==='pro'&&function_exists('mpweb_render_route')&&mpweb_render_route($path))exit;
 $public=['','about','blog','contact','faq','help','how-it-works','pricing','pro'];
 if(!in_array($path,$public,true))return;
 $f=mpol_file(get_template_directory(),$path?$path.'/index.html':'index.html');
 if(!$f)mpol_notfound();
 $html=file_get_contents($f);
 // Public pages are the original source. Replace backend scripts only on routes that would call the retired backend.
 if($path==='pro'&&!function_exists('mpweb_render_route'))mpol_preview('pro');
 if(preg_match('~supabase(?:\\.min\\.js|\\.co)|/assets/(?:account-flow|staff-portal|wizard|business-dashboard-v2|dashboard)\\.js~i',$html))mpol_preview($path);
 // Keep original visible layout; use a canonical absolute base so index.html and slash URLs behave identically.
 $html=preg_replace('~<head>~i','<head><base href="'.esc_url(home_url($path?'/'.$path.'/':'/')).'">',$html,1);
 mpol_out($html);
},5);
