<?php
/**
 * Home page: short answer, universal "Ci sta?" tool, guide (sizes table, how to use, FAQ),
 * category hubs, most-searched sizes. Title and text come from the page with front matter
 * "front_page: true": the part before <!-- qm:tool --> is the short answer above the tool (keep
 * it short so the tool stays on the first phone screen), the rest goes below the tool. Without
 * that page the site name and tagline are shown.
 *
 * @package QuantoMisura
 */

defined( 'ABSPATH' ) || exit;

get_template_part( 'parts/header' );
?>
<main id="contenuto" class="qm-main qm-wrap qm-home">
	<div class="qm-hero">
		<?php
		$qm_guide = '';
		if ( 'page' === get_option( 'show_on_front' ) && have_posts() ) :
			the_post();
			$qm_parts = preg_split( qm_marker_pattern( 'tool' ), qm_get_content(), 2 );
			$qm_guide = isset( $qm_parts[1] ) ? trim( $qm_parts[1] ) : '';
			?>
		<h1><?php the_title(); ?></h1>
		<div class="qm-prose qm-hero__intro">
			<?php echo $qm_parts[0]; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- the_content output from trusted Git content. ?>
		</div>
		<?php else : ?>
		<h1><?php bloginfo( 'name' ); ?></h1>
		<p class="qm-hero__intro"><?php bloginfo( 'description' ); ?></p>
		<?php endif; ?>
	</div>

	<?php
	echo qm_tool(); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in qm_tool().

	if ( '' !== $qm_guide ) {
		echo '<div class="qm-prose qm-home__guide">' . $qm_guide . '</div>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- the_content output from trusted Git content.
	}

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
