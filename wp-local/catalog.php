<?php
defined('ABSPATH') || exit;
function mpwl_table($name){
 global $wpdb;
 if(!in_array($name,['services','areas','pages'],true))throw new InvalidArgumentException('Unknown table');
 return $wpdb->prefix.'mpwl_'.$name;
}
function mpwl_create_tables(){
 global $wpdb;require_once ABSPATH.'wp-admin/includes/upgrade.php';
 $collate=$wpdb->get_charset_collate();
 foreach(['services','areas'] as $name){
  $t=mpwl_table($name);
  dbDelta("CREATE TABLE $t (
   id bigint unsigned NOT NULL AUTO_INCREMENT,
   slug varchar(190) NOT NULL,
   name varchar(255) NOT NULL,
   classification varchar(190) NOT NULL DEFAULT '',
   PRIMARY KEY  (id),
   UNIQUE KEY slug (slug)
  ) ENGINE=InnoDB $collate;");
 }
 $t=mpwl_table('pages');
 dbDelta("CREATE TABLE $t (
  area_id bigint unsigned NOT NULL,
  service_id bigint unsigned NOT NULL,
  editorial longtext NULL,
  approved tinyint unsigned NOT NULL DEFAULT 0,
  created_at datetime NOT NULL,
  PRIMARY KEY  (area_id,service_id),
  KEY service_area (service_id,area_id),
  KEY approved (approved,service_id,area_id)
 ) ENGINE=InnoDB $collate;");
}
function mpwl_catalogues(){
 $root=__DIR__.'/data/';
 $out=[];
 foreach(['services','areas'] as $name){
  $path=$root.$name.'.json';
  if(!is_readable($path))throw new RuntimeException('Missing bundled '.$name.'.json');
  $rows=json_decode(file_get_contents($path),true,512,JSON_THROW_ON_ERROR);
  if(!is_array($rows)||count($rows)!==1000)throw new RuntimeException('Exactly 1000 '.$name.' required');
  $seen=[];
  foreach($rows as $row){
   $slug=$row['slug']??'';$label=$row['name']??'';
   if(!is_string($slug)||strlen($slug)>190||!preg_match('/^[a-z0-9]+(?:-[a-z0-9]+)*$/D',$slug)||isset($seen[$slug])||!is_string($label)||trim($label)==='')throw new RuntimeException('Invalid or duplicate catalogue entry');
   $seen[$slug]=true;
  }
  $out[$name]=$rows;
 }
 return $out;
}
function mpwl_build_pages(){
 global $wpdb;
 // Database advisory lock serializes cron and manual runs on the same site.
 $lock='mpwl_'.substr(hash('sha256',DB_NAME.$wpdb->prefix),0,48);
 if((int)$wpdb->get_var($wpdb->prepare('SELECT GET_LOCK(%s,0)',$lock))!==1)return;
 try{
  $catalog=mpwl_catalogues();
  $fingerprint=hash('sha256',wp_json_encode($catalog));
  $prior=get_option('mpwl_catalogue_hash','');
  if($prior&&$prior!==$fingerprint)throw new RuntimeException('Catalogue changed; controlled migration required.');
  if(!$prior){
   // A partial seed can be resumed without changing existing slug IDs.
   foreach($catalog as $type=>$rows){
    $t=mpwl_table($type);
    foreach(array_chunk($rows,100) as $batch){
     $values=[];$args=[];
     foreach($batch as $r){
      $values[]='(%s,%s,%s)';
      array_push($args,$r['slug'],$r['name'],(string)($r['category']??$r['province']??''));
     }
     $q=$wpdb->prepare("INSERT INTO $t (slug,name,classification) VALUES ".implode(',',$values)." ON DUPLICATE KEY UPDATE slug=VALUES(slug)",$args);
     if($wpdb->query($q)===false)throw new RuntimeException('Catalogue insert failed: '.$type);
    }
    if((int)$wpdb->get_var("SELECT COUNT(*) FROM $t")!==1000)throw new RuntimeException('Unexpected catalogue count: '.$type);
    $actual=$wpdb->get_col("SELECT slug FROM $t ORDER BY slug");
    $expected=array_column($rows,'slug');sort($expected,SORT_STRING);sort($actual,SORT_STRING);
    if($actual!==$expected)throw new RuntimeException('Catalogue slug mismatch: '.$type);
   }
   update_option('mpwl_catalogue_hash',$fingerprint,false);
  }
  $s=mpwl_table('services');$a=mpwl_table('areas');$p=mpwl_table('pages');
  $cursor=(int)get_option('mpwl_page_cursor',0);
  $ids=array_map('intval',$wpdb->get_col($wpdb->prepare("SELECT id FROM $s WHERE id>%d ORDER BY id LIMIT 10",$cursor)));
  if($ids){
   $list=implode(',',$ids);
   $result=$wpdb->query("INSERT INTO $p (area_id,service_id,created_at) SELECT a.id,s.id,UTC_TIMESTAMP() FROM $a a CROSS JOIN $s s WHERE s.id IN ($list) ON DUPLICATE KEY UPDATE service_id=VALUES(service_id)");
   if($result===false)throw new RuntimeException('Page batch insert failed.');
   $count=(int)$wpdb->get_var("SELECT COUNT(*) FROM $p WHERE service_id IN ($list)");
   if($count!==count($ids)*1000)throw new RuntimeException('Page batch verification failed.');
   update_option('mpwl_page_cursor',max($ids),false);
   update_option('mpwl_status','Building persistent page records',false);
   if(!wp_next_scheduled('mpwl_build_pages'))wp_schedule_single_event(time()+5,'mpwl_build_pages');
  }else{
   $count=(int)$wpdb->get_var("SELECT COUNT(*) FROM $p p JOIN $a a ON a.id=p.area_id JOIN $s s ON s.id=p.service_id");
   $total=(int)$wpdb->get_var("SELECT COUNT(*) FROM $p");
   if($count!==1000000||$total!==1000000)throw new RuntimeException('Final page verification failed.');
   update_option('mpwl_status','1,000,000 local page records created and counted',false);
  }
 }catch(Throwable $e){update_option('mpwl_status','Stopped: '.$e->getMessage(),false);}
 finally{$wpdb->get_var($wpdb->prepare('SELECT RELEASE_LOCK(%s)',$lock));}
}
// Kept callable for the original interface adapter; no public route is enabled
// until that adapter has been ported and tested.
function mpwl_get_page($area,$service){
 global $wpdb;
 $a=mpwl_table('areas');$s=mpwl_table('services');$p=mpwl_table('pages');
 return $wpdb->get_row($wpdb->prepare("SELECT a.slug area_slug,a.name area_name,a.classification province,s.slug service_slug,s.name service_name,s.classification category,p.editorial,p.approved FROM $p p JOIN $a a ON a.id=p.area_id JOIN $s s ON s.id=p.service_id WHERE a.slug=%s AND s.slug=%s",$area,$service));
}
