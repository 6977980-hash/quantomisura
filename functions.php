<?php
/**
 * QuantoMisura theme bootstrap.
 *
 * @package QuantoMisura
 */

defined( 'ABSPATH' ) || exit;

define( 'QM_DIR', __DIR__ );
define( 'QM_URI', get_template_directory_uri() );

require_once QM_DIR . '/inc/helpers.php';
require_once QM_DIR . '/inc/setup.php';
require_once QM_DIR . '/inc/seo.php';
require_once QM_DIR . '/inc/schema.php';
require_once QM_DIR . '/inc/sitemap.php';
require_once QM_DIR . '/inc/content-sync.php';
require_once QM_DIR . '/inc/ads.php';
require_once QM_DIR . '/inc/indexnow.php';
require_once QM_DIR . '/inc/launch.php';
require_once QM_DIR . '/inc/tool.php';
require_once QM_DIR . '/inc/planner.php';
require_once QM_DIR . '/inc/template.php';
