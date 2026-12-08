<?php
defined('ABSPATH') || exit;
require_once __DIR__.'/includes/marketplace.php';
add_action('after_setup_theme',function(){add_theme_support('title-tag');add_theme_support('post-thumbnails');add_theme_support('html5',array('search-form','gallery','caption','style','script'));});
add_action('wp_enqueue_scripts',function(){wp_enqueue_style('mp-market',get_stylesheet_uri(),array(),'0.1.0');});
