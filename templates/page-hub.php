<?php
/**
 * Template Name: Hub (categoria)
 *
 * Category hub (e.g. Camera da letto): intro from Markdown + cards of the pages whose
 * front matter "parent" is this hub's slug.
 *
 * @package QuantoMisura
 */

defined( 'ABSPATH' ) || exit;

get_template_part( 'parts/header' );
?>
<main id="contenuto" class="qm-main qm-wrap">
	<?php get_template_part( 'parts/breadcrumbs' ); ?>
	<?php
	while ( have_posts() ) :
		the_post();
		?>
	<article class="qm-article qm-hub">
		<h1><?php the_title(); ?></h1>
		<div class="qm-prose">
			<?php echo qm_get_content(); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- the_content output from trusted Git content. ?>
		</div>
		<?php
		get_template_part(
			'parts/cards',
			null,
			array(
				'pages'      => qm_hub_children( (string) get_post_field( 'post_name', get_the_ID() ) ),
				'title'      => 'Tutte le misure',
				'heading_id' => 'tutte-le-misure',
			)
		);
		echo qm_ad_slot( 'in-content' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in qm_ad_slot().
		?>
	</article>
	<?php endwhile; ?>
</main>
<?php
get_template_part( 'parts/footer' );
