<?php
/**
 * Template Name: Legale / informazioni
 *
 * Legal and trust pages (Privacy, Cookie, Termini, Disclaimer, Chi siamo, Contatti, Metodologia).
 * No ads, no tool. These pages are listed in the footer.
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
	<article class="qm-article qm-legal">
		<h1><?php the_title(); ?></h1>
		<div class="qm-prose">
			<?php echo qm_get_content(); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- the_content output from trusted Git content. ?>
		</div>
		<p class="qm-updated">Ultimo aggiornamento: <time datetime="<?php echo esc_attr( (string) get_the_modified_date( 'Y-m-d' ) ); ?>"><?php echo esc_html( qm_date_it( (string) get_the_modified_date( 'Y-m-d' ) ) ); ?></time></p>
	</article>
	<?php endwhile; ?>
</main>
<?php
get_template_part( 'parts/footer' );
