<?php
/**
 * Fallback template. Real templates (home, hub, misura, legal) arrive in Phase 1.
 *
 * @package QuantoMisura
 */

defined( 'ABSPATH' ) || exit;
?><!DOCTYPE html>
<html <?php language_attributes(); ?>>
<head>
<meta charset="<?php bloginfo( 'charset' ); ?>">
<meta name="viewport" content="width=device-width, initial-scale=1">
<?php wp_head(); ?>
</head>
<body <?php body_class(); ?>>
<?php wp_body_open(); ?>
<a class="qm-skip" href="#contenuto">Vai al contenuto</a>
<main id="contenuto" class="qm-main">
<?php if ( is_404() ) : ?>
	<h1>Pagina non trovata</h1>
	<p><a href="<?php echo esc_url( home_url( '/' ) ); ?>">Torna alla home</a></p>
<?php elseif ( have_posts() ) : ?>
	<?php
	while ( have_posts() ) :
		the_post();
		?>
		<article id="post-<?php the_ID(); ?>">
			<?php if ( is_singular() ) : ?>
				<h1><?php the_title(); ?></h1>
			<?php else : ?>
				<h2><a href="<?php the_permalink(); ?>"><?php the_title(); ?></a></h2>
			<?php endif; ?>
			<?php
			if ( is_singular() ) {
				the_content();
			}
			?>
		</article>
	<?php endwhile; ?>
<?php else : ?>
	<h1><?php bloginfo( 'name' ); ?></h1>
	<p>Nessun contenuto disponibile.</p>
<?php endif; ?>
</main>
<?php wp_footer(); ?>
</body>
</html>
