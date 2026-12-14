<?php
/**
 * Default page (no template chosen in front matter): breadcrumbs, title, content.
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
	<article class="qm-article">
		<h1><?php the_title(); ?></h1>
		<div class="qm-prose">
			<?php echo qm_get_content(); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- the_content output from trusted Git content. ?>
		</div>
	</article>
	<?php endwhile; ?>
</main>
<?php
get_template_part( 'parts/footer' );
