<?php
defined('ABSPATH') || exit;
require_once __DIR__.'/wp-bridge/bridge.php';
add_action('after_setup_theme', static function(){add_theme_support('title-tag');add_theme_support('post-thumbnails');});
