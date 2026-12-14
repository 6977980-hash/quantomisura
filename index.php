<?php
/**
 * Fallback template (the site uses pages only; posts and archives are not used).
 *
 * @package QuantoMisura
 */

defined( 'ABSPATH' ) || exit;

get_template_part( 'parts/header' );
?>
<main id="contenuto" class="qm-main qm-wrap">
	<?php if ( have_posts() ) : ?>
		<?php
		while ( have_posts() ) :
			the_post();
			?>
		<article class="qm-article">
			<?php if ( is_singular() ) : ?>
			<h1><?php the_title(); ?></h1>
			<div class="qm-prose">
				<?php echo qm_get_content(); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- the_content output. ?>
			</div>
			<?php else : ?>
			<h2><a href="<?php the_permalink(); ?>"><?php the_title(); ?></a></h2>
			<?php endif; ?>
		</article>
		<?php endwhile; ?>
	<?php else : ?>
	<h1><?php bloginfo( 'name' ); ?></h1>
	<p>Nessun contenuto disponibile.</p>
	<?php endif; ?>
</main>
<?php
get_template_part( 'parts/footer' );
