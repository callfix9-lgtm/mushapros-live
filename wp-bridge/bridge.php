<?php
defined('ABSPATH') || exit;
// Original frontend bridge only. Supabase remains the authority for identities,
// permissions, data, payments and messaging. No credentials or privileged keys.
function mpob_roots(){return ['about','account','blog','contact','customer','dashboard','faq','help','how-it-works','inventory','local','locations','pricing','pro','quotes','request','service','services'];}
function mpob_file($root,$relative){
  $base=realpath($root); if($base===false)return false;
  $file=realpath($base.DIRECTORY_SEPARATOR.$relative);
  return $file!==false && is_file($file) && str_starts_with($file,$base.DIRECTORY_SEPARATOR) ? $file : false;
}
function mpob_resolve($path){
  $path=trim($path,'/');
  if($path==='')return ['index.html',false];
  foreach(explode('/',$path) as $part){if($part==='.'||$part==='..'||!preg_match('/^[a-zA-Z0-9_.-]+$/D',$part))return false;}
  if($path==='index.html'||$path==='404.html')return [$path,false];
  $first=explode('/',$path)[0];
  if($first==='assets' || $first==='data'){
    $ext=strtolower(pathinfo($path,PATHINFO_EXTENSION));
    if(!in_array($ext,['js','css','json','webp','png','jpg','jpeg','svg','gif','ico','woff','woff2','ttf','webmanifest'],true))return false;
    if($first==='data'&&!in_array($path,['data/services.json','data/locations.json','data/page-inventory.json'],true))return false;
    return [$path,true];
  }
  if(!in_array($first,mpob_roots(),true))return false;
  if(str_ends_with($path,'.html'))return [$path,false];
  return [$path.'/index.html',false];
}
function mpob_map_file($relative){
  if(!preg_match('~^assets/maps/zimbabwe/[a-zA-Z0-9_-]+\\.json$~D',$relative))return false;
  foreach(wp_get_themes() as $theme){
    $found=mpob_file($theme->get_stylesheet_directory(),$relative);
    if($found)return $found;
  }
  return false;
}
add_action('template_redirect',static function(){
  if(is_admin()||is_feed()||wp_doing_ajax())return;
  if(!in_array($_SERVER['REQUEST_METHOD']??'GET',['GET','HEAD'],true))return;
  // The upstream frontend uses absolute root-domain paths. Refuse subdirectory deployments.
  if(trim((string)wp_parse_url(home_url('/'),PHP_URL_PATH),'/')!=='')return;
  $raw=wp_parse_url($_SERVER['REQUEST_URI']??'/',PHP_URL_PATH);
  if(!is_string($raw)||str_contains($raw,'%'))return;
  $route=mpob_resolve($raw);if(!$route)return;
  [$relative,$asset]=$route;
  $file=mpob_file(get_template_directory(),$relative);
  if(!$file&&$asset)$file=mpob_map_file($relative);
  if(!$file)return;
  // Keep relative upstream links working when visitors omit the trailing slash.
  if(!$asset&&str_ends_with($relative,'/index.html')&&!str_ends_with($raw,'/')&&!str_ends_with($raw,'.html')){
    $url=home_url($raw.'/');$query=wp_parse_url($_SERVER['REQUEST_URI']??'',PHP_URL_QUERY);
    wp_safe_redirect($url.($query?'?'.$query:''),302);exit;
  }
  $mime=['html'=>'text/html; charset=UTF-8','js'=>'application/javascript; charset=UTF-8','css'=>'text/css; charset=UTF-8','json'=>'application/json; charset=UTF-8','svg'=>'image/svg+xml','png'=>'image/png','jpg'=>'image/jpeg','jpeg'=>'image/jpeg','webp'=>'image/webp','gif'=>'image/gif','ico'=>'image/x-icon','woff'=>'font/woff','woff2'=>'font/woff2','ttf'=>'font/ttf','webmanifest'=>'application/manifest+json'];
  status_header($relative==='404.html'?404:200);
  header('X-Content-Type-Options: nosniff');
  header('Content-Type: '.$mime[strtolower(pathinfo($relative,PATHINFO_EXTENSION))]);
  if(!$asset){nocache_headers();header('X-Robots-Tag: noindex, nofollow',true);}else{header('Cache-Control: public, max-age=300',true);}
  header('Content-Length: '.filesize($file));
  if(($_SERVER['REQUEST_METHOD']??'GET')!=='HEAD')readfile($file);
  exit;
},0);
add_action('after_switch_theme',static function(){
  // Never overwrite existing pages, user records or WordPress database settings.
  foreach(['about'=>'About','account'=>'Account','blog'=>'Blog','contact'=>'Contact','customer'=>'Customer portal','dashboard'=>'Dashboard','faq'=>'Frequently asked questions','help'=>'Help','how-it-works'=>'How it works','locations'=>'Locations','pricing'=>'Pricing','pro'=>'Join as a professional','quotes'=>'Quotes','request'=>'Request quotes','services'=>'Services'] as $slug=>$title){
    if(!mpob_file(get_template_directory(),$slug.'/index.html'))continue;
    if(!get_page_by_path($slug,OBJECT,'page'))wp_insert_post(['post_title'=>$title,'post_name'=>$slug,'post_type'=>'page','post_status'=>'publish','post_content'=>'<!-- MushaPros original frontend route -->']);
  }
  flush_rewrite_rules(false);
});
add_action('admin_menu',static function(){
  add_menu_page('MushaPros original frontend','MushaPros','manage_options','mp-original-bridge',static function(){
    if(!current_user_can('manage_options'))return;
    echo '<div class="wrap"><h1>MushaPros original frontend</h1><p>Compatibility staging build. Existing Supabase remains the backend; no local marketplace migration has occurred.</p>';
    if(!get_option('permalink_structure'))echo '<p><strong>Enable pretty permalinks in Settings → Permalinks (Post name).</strong></p>';
    if(trim((string)wp_parse_url(home_url('/'),PHP_URL_PATH),'/')!=='')echo '<p><strong>Install at the root of a dedicated domain. Subdirectory deployment is unsupported.</strong></p>';
    echo '<p><a class="button button-primary" href="'.esc_url(home_url('/dashboard/staff/')).'">Open original staff portal</a> <a class="button" href="'.esc_url(home_url('/')).'">Open original website</a></p>';
    echo '<p>Staff portal still requires its original Supabase staff account. Configure SMTP and redirect allowlist in Supabase Auth. No SMTP password is stored here.</p><h2>Local map data</h2>';
    $found=false;foreach(wp_get_themes() as $theme){$path=$theme->get_stylesheet_directory().'/assets/maps/zimbabwe';if(is_dir($path)){ $count=count(glob($path.'/*.json')?:[]); if($count>0){$found=true;echo '<p>'.esc_html($theme->get('Name')).': '.esc_html((string)$count).' local JSON files.</p>';}}}
    if(!$found)echo '<p>No local road map archive found in installed themes. Keep the previous 217 MB data theme installed but inactive for the map fallback. Do not launch until the map has been verified.</p>';
    echo '</div>';
  },'dashicons-admin-site-alt3',30);
});
