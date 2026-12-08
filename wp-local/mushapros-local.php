<?php
/**
 * Plugin Name: MushaPros Local Migration Foundation
 * Description: Development-only local WordPress authentication and persistent service-area page registry.
 * Version: 0.1.0
 * Requires PHP: 8.0
 */
defined('ABSPATH') || exit;
require_once __DIR__.'/catalog.php';
require_once __DIR__.'/auth.php';
register_activation_hook(__FILE__, 'mpwl_install');
register_deactivation_hook(__FILE__, static function(){wp_clear_scheduled_hook('mpwl_build_pages');});
function mpwl_install(){
 if(is_multisite())wp_die('Use a dedicated single-site WordPress installation.');
 add_role('mp_customer','MushaPros customer',['read'=>true]);
 add_role('mp_professional','MushaPros professional',['read'=>true]);
 mpwl_create_tables();
 if(!wp_next_scheduled('mpwl_build_pages'))wp_schedule_single_event(time()+5,'mpwl_build_pages');
}
add_action('mpwl_build_pages','mpwl_build_pages');
add_action('admin_menu',static function(){
 add_menu_page('MushaPros local migration','MushaPros local','manage_options','mpwl-local',static function(){
  global $wpdb;
  if(!current_user_can('manage_options'))return;
  echo '<div class="wrap"><h1>Local database migration — development only</h1><p>Original dashboards have not yet been converted. Do not launch or register real customers on this build.</p>';
  foreach(['services','areas','pages'] as $name){
   $n=$wpdb->get_var('SELECT COUNT(*) FROM '.mpwl_table($name));
   echo '<p>'.esc_html(ucfirst($name)).': '.esc_html($n===null?'Unavailable':number_format_i18n((int)$n)).'</p>';
  }
  echo '<p>Build status: '.esc_html(get_option('mpwl_status','Not started')).'</p><p>Target: 1,000,000 persisted service-area page records. The build stops if the exact validated catalogues are missing.</p>';
  echo '<form method="post" action="'.esc_url(admin_url('admin-post.php')).'"><input type="hidden" name="action" value="mpwl_run_batch">';
  wp_nonce_field('mpwl_run_batch');submit_button('Run next database batch');echo '</form></div>';
 },'dashicons-location-alt',31);
});
add_action('admin_post_mpwl_run_batch',static function(){
 if(!current_user_can('manage_options'))wp_die('Forbidden','',['response'=>403]);
 check_admin_referer('mpwl_run_batch');mpwl_build_pages();
 wp_safe_redirect(admin_url('admin.php?page=mpwl-local'));exit;
});
