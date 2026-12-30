<?php
/**
 * Template Name: Misura (pagina parola chiave)
 *
 * Keyword page (SPEC §3): breadcrumbs, H1, answer + table (Markdown), "Ci sta?" tool (or the bedroom planner),
 * ad slot 1, guide, ad slot 2, FAQ, next question, related sizes, sources.
 * Desktop (≥ 1100 px) adds a sticky sidebar ad slot (not on the planner page).
 *
 * @package QuantoMisura
 */

defined( 'ABSPATH' ) || exit;

get_template_part( 'parts/header' );
?>
<main id="contenuto" class="qm-main qm-wrap">
	<?php get_template_part( 'parts/breadcrumbs' ); ?>
	<div class="qm-layout">
		<?php
		while ( have_posts() ) :
			the_post();
			$qm_item = (string) get_post_meta( get_the_ID(), '_qm_item', true );
			// The planner has many buttons: no ad right below it (AdSense placement policy), only ad 2.
			$qm_body = qm_assemble_misura(
				qm_insert_chart( qm_get_content(), (int) get_the_ID() ),
				QM_PLANNER_ITEM === $qm_item ? qm_planner() : qm_tool( $qm_item ),
				QM_PLANNER_ITEM === $qm_item ? '' : qm_ad_slot( 'after-tool' ),
				qm_ad_slot( 'in-content' )
			);
			?>
		<article class="qm-article qm-misura">
			<h1><?php the_title(); ?></h1>
			<?php get_template_part( 'parts/byline' ); ?>
			<div class="qm-prose">
				<?php echo $qm_body; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- the_content output from trusted Git content + theme markup. ?>
			</div>
			<?php
			get_template_part( 'parts/next-question' );
			get_template_part( 'parts/related' );
			get_template_part( 'parts/sources' );
			?>
		</article>
		<?php endwhile; ?>
		<?php
		// No sidebar ad beside the planner: it would stay next to its buttons while they are used.
		$qm_sidebar_ad = QM_PLANNER_ITEM === get_post_meta( get_queried_object_id(), '_qm_item', true ) ? '' : qm_ad_slot( 'sidebar' );
		if ( '' !== $qm_sidebar_ad ) :
			?>
		<div class="qm-aside">
			<?php echo $qm_sidebar_ad; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in qm_ad_slot(). ?>
		</div>
		<?php endif; ?>
	</div>
</main>
<?php
get_template_part( 'parts/footer' );
