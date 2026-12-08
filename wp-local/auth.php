<?php
defined('ABSPATH') || exit;
function mpwl_is_market_user($u){
 return $u instanceof WP_User && (bool)array_intersect((array)$u->roles,['mp_customer','mp_professional']);
}
add_filter('auth_cookie_expiration',static function($seconds,$id){
 return mpwl_is_market_user(get_userdata($id))?min($seconds,DAY_IN_SECONDS):$seconds;
},10,2);
add_filter('authenticate',static function($user){
 if(mpwl_is_market_user($user)&&get_user_meta($user->ID,'mp_verified',true)!=='1')return new WP_Error('mpwl_unverified','Verify your email before signing in.');
 return $user;
},99);
function mpwl_verification_mail($id){
 $u=get_userdata($id);if(!mpwl_is_market_user($u))return false;
 $token=bin2hex(random_bytes(32));
 update_user_meta($id,'mpwl_verify_hash',hash('sha256',$token));
 update_user_meta($id,'mpwl_verify_expiry',time()+DAY_IN_SECONDS);
 $link=add_query_arg(['action'=>'mpwl_verify','uid'=>$id,'token'=>$token],admin_url('admin-post.php'));
 return wp_mail($u->user_email,'Confirm your MushaPros email',"Welcome to MushaPros. Confirm your email within 24 hours:\n\n".$link);
}
function mpwl_verify(){
 $id=absint($_GET['uid']??0);$token=sanitize_text_field(wp_unslash($_GET['token']??''));
 $stored=(string)get_user_meta($id,'mpwl_verify_hash',true);
 if(!mpwl_is_market_user(get_userdata($id))||!preg_match('/^[a-f0-9]{64}$/D',$token)||!$stored||!hash_equals($stored,hash('sha256',$token))||(int)get_user_meta($id,'mpwl_verify_expiry',true)<time())wp_die('Invalid or expired link. Request a new confirmation email.','',['response'=>400]);
 update_user_meta($id,'mp_verified','1');delete_user_meta($id,'mpwl_verify_hash');delete_user_meta($id,'mpwl_verify_expiry');
 nocache_headers();wp_safe_redirect(add_query_arg(['view'=>'login','verified'=>'1'],home_url('/account/')));exit;
}
add_action('admin_post_nopriv_mpwl_verify','mpwl_verify');
add_action('admin_post_mpwl_verify','mpwl_verify');
function mpwl_same_origin(){
 $origin=(string)($_SERVER['HTTP_ORIGIN']??'');
 $expected=wp_parse_url(home_url('/'));$given=wp_parse_url($origin);
 return $given&&isset($given['scheme'],$given['host'],$expected['scheme'],$expected['host'])&&strtolower($given['host'])===strtolower($expected['host'])&&$given['scheme']===$expected['scheme']&&(int)($given['port']??($given['scheme']==='https'?443:80))===(int)($expected['port']??($expected['scheme']==='https'?443:80));
}
function mpwl_rate_limit($action,$email){
 $ip=(string)($_SERVER['REMOTE_ADDR']??'unknown');
 $key='mpwl_rate_'.substr(hash_hmac('sha256',$action.'|'.$ip,wp_salt('auth')),0,40);
 $n=(int)get_transient($key);if($n>=15)return false;
 set_transient($key,$n+1,10*MINUTE_IN_SECONDS);
 if(in_array($action,['register','resend','reset'],true)){
  $k='mpwl_mail_'.substr(hash_hmac('sha256',strtolower($email),wp_salt('auth')),0,40);
  if(get_transient($k))return false;
  set_transient($k,1,MINUTE_IN_SECONDS);
 }
 return true;
}
function mpwl_auth_action(){
 nocache_headers();
 if(($_SERVER['REQUEST_METHOD']??'')!=='POST'||!mpwl_same_origin()||!wp_verify_nonce(sanitize_text_field(wp_unslash($_POST['nonce']??'')),'mpwl_auth'))wp_send_json_error(['message'=>'Request not permitted. Refresh the page.'],403);
 $op=sanitize_key(wp_unslash($_POST['operation']??''));
 $email=sanitize_email(wp_unslash($_POST['email']??''));
 $password=(string)wp_unslash($_POST['password']??'');
 if($op==='session'){
  $u=wp_get_current_user();
  wp_send_json_success(['user'=>mpwl_is_market_user($u)?['id'=>$u->ID,'email'=>$u->user_email,'verified'=>get_user_meta($u->ID,'mp_verified',true)==='1','role'=>in_array('mp_professional',$u->roles,true)?'pro':'customer']:null,'nonce'=>wp_create_nonce('mpwl_auth')]);
 }
 if($op==='logout'){wp_logout();wp_send_json_success(['message'=>'Signed out.']);}
 if(!in_array($op,['register','resend','reset','login'],true)||!is_email($email))wp_send_json_error(['message'=>'Enter a valid email.'],400);
 if(!mpwl_rate_limit($op,$email))wp_send_json_error(['message'=>'Too many attempts. Try again later.'],429);
 $u=get_user_by('email',$email);
 if($op==='register'){
  if(strlen($password)<12||strlen($password)>4096)wp_send_json_error(['message'=>'Use a password of at least 12 characters.'],400);
  if(!$u){
   $role=($_POST['role']??'')==='pro'?'mp_professional':'mp_customer';
   $id=wp_insert_user(['user_login'=>'mp_'.wp_generate_password(24,false,false),'user_email'=>$email,'user_pass'=>$password,'role'=>$role]);
   if(!is_wp_error($id)){update_user_meta($id,'mp_verified','0');if($role==='mp_professional')update_user_meta($id,'mp_approved','0');mpwl_verification_mail($id);}
  }elseif(mpwl_is_market_user($u)&&get_user_meta($u->ID,'mp_verified',true)!=='1')mpwl_verification_mail($u->ID);
  wp_send_json_success(['message'=>'If registration is available, check your inbox for confirmation.']);
 }
 if($op==='resend'){
  if(mpwl_is_market_user($u)&&get_user_meta($u->ID,'mp_verified',true)!=='1')mpwl_verification_mail($u->ID);
  wp_send_json_success(['message'=>'If your account is awaiting confirmation, check your inbox.']);
 }
 if($op==='reset'){
  if(mpwl_is_market_user($u))retrieve_password($u->user_login);
  wp_send_json_success(['message'=>'If an account exists, check your inbox for reset instructions.']);
 }
 if(!mpwl_is_market_user($u)||strlen($password)>4096)wp_send_json_error(['message'=>'Invalid credentials or unverified email.'],401);
 $authenticated=wp_authenticate($u->user_login,$password);
 if(is_wp_error($authenticated)||!mpwl_is_market_user($authenticated))wp_send_json_error(['message'=>'Invalid credentials or unverified email.'],401);
 wp_set_current_user($authenticated->ID);wp_set_auth_cookie($authenticated->ID,true,is_ssl());do_action('wp_login',$authenticated->user_login,$authenticated);
 wp_send_json_success(['user'=>['id'=>$authenticated->ID,'email'=>$authenticated->user_email,'verified'=>true,'role'=>in_array('mp_professional',$authenticated->roles,true)?'pro':'customer']]);
}
add_action('wp_ajax_mpwl_auth','mpwl_auth_action');
add_action('wp_ajax_nopriv_mpwl_auth','mpwl_auth_action');
// The original frontend must receive a fresh nonce from a no-cache WordPress page.
// Do not include mail credentials in browser scripts, plugin source or Git.
