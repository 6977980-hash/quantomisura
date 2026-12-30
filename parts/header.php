<?php
/**
 * Document head + site header (logo, categories and room planner in the nav). Used by every template.
 *
 * @package QuantoMisura
 */

defined( 'ABSPATH' ) || exit;

$qm_hubs        = qm_pages_with_template( QM_TPL_HUB );
$qm_current_hub = qm_current_hub();
$qm_plan_page   = qm_page_by_slug( QM_PLANNER_SLUG );
$qm_on_plan     = $qm_plan_page && is_page( $qm_plan_page->ID );
if ( $qm_on_plan ) {
	$qm_current_hub = null; // The planner has its own menu entry: only that one is marked.
}
?><!DOCTYPE html>
<html <?php language_attributes(); ?>>
<head>
<meta charset="<?php bloginfo( 'charset' ); ?>">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#0b4f8a">
<?php wp_head(); ?>
</head>
<body <?php body_class(); ?>>
<?php wp_body_open(); ?>
<a class="qm-skip" href="#contenuto">Vai al contenuto</a>
<header class="qm-header">
	<div class="qm-wrap qm-header__in">
		<a class="qm-brand" href="<?php echo esc_url( home_url( '/' ) ); ?>"<?php echo is_front_page() ? ' aria-current="page"' : ''; ?>>
			<?php echo qm_logo_svg(); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- static SVG. ?>
			<span class="qm-brand__name">Quanto<strong>Misura</strong></span>
		</a>
		<?php if ( $qm_hubs ) : ?>
		<nav class="qm-nav" aria-label="Menu principale">
			<ul class="qm-nav__list">
				<?php foreach ( $qm_hubs as $qm_hub ) : ?>
				<li><a class="qm-nav__link" href="<?php echo esc_url( (string) get_permalink( $qm_hub ) ); ?>"<?php echo ( $qm_current_hub && $qm_current_hub->ID === $qm_hub->ID ) ? ' aria-current="' . ( get_queried_object_id() === $qm_hub->ID ? 'page' : 'true' ) . '"' : ''; ?>><?php echo esc_html( get_the_title( $qm_hub ) ); ?></a></li>
				<?php endforeach; ?>
				<?php if ( $qm_plan_page ) : ?>
				<li><a class="qm-nav__link" href="<?php echo esc_url( (string) get_permalink( $qm_plan_page ) ); ?>"<?php echo $qm_on_plan ? ' aria-current="page"' : ''; ?>>Pianta 2D</a></li>
				<?php endif; ?>
			</ul>
		</nav>
		<?php endif; ?>
	</div>
</header>
