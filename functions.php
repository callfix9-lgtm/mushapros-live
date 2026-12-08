<?php
defined('ABSPATH') || exit;
require_once __DIR__.'/wp-site/routes.php';
add_action('after_setup_theme',function(){add_theme_support('title-tag');add_theme_support('post-thumbnails');});
add_action('after_switch_theme',function(){if(!get_option('permalink_structure')){global $wp_rewrite;$wp_rewrite->set_permalink_structure('/%postname%/');}flush_rewrite_rules();});
