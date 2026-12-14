<?php
/**
 * Home page: intro, universal "Ci sta?" tool, category hubs, most-searched sizes.
 * Title and intro come from the page with front matter "front_page: true"; without it the
 * site name and tagline are shown.
 *
 * @package QuantoMisura
 */

defined( 'ABSPATH' ) || exit;

get_template_part( 'parts/header' );
?>
<main id="contenuto" class="qm-main qm-wrap qm-home">
	<div class="qm-hero">
		<?php if ( 'page' === get_option( 'show_on_front' ) && have_posts() ) : ?>
			<?php the_post(); ?>
		<h1><?php the_title(); ?></h1>
		<div class="qm-prose qm-hero__intro">
			<?php echo qm_get_content(); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- the_content output from trusted Git content. ?>
		</div>
		<?php else : ?>
		<h1><?php bloginfo( 'name' ); ?></h1>
		<p class="qm-hero__intro"><?php bloginfo( 'description' ); ?></p>
		<?php endif; ?>
	</div>

	<?php
	echo qm_tool(); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in qm_tool().

	get_template_part(
		'parts/cards',
		null,
		array(
			'pages'      => qm_pages_with_template( QM_TPL_HUB ),
			'title'      => 'Categorie',
			'heading_id' => 'categorie',
		)
	);

	echo qm_ad_slot( 'home' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in qm_ad_slot().

	get_template_part(
		'parts/cards',
		null,
		array(
			'pages'      => qm_pages_with_template( QM_TPL_MISURA, 8 ),
			'title'      => 'Le misure più cercate',
			'heading_id' => 'piu-cercate',
		)
	);
	?>
</main>
<?php
get_template_part( 'parts/footer' );
