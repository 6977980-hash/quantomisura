<?php
/**
 * 404: clear message, way home, category hubs.
 *
 * @package QuantoMisura
 */

defined( 'ABSPATH' ) || exit;

get_template_part( 'parts/header' );
?>
<main id="contenuto" class="qm-main qm-wrap">
	<article class="qm-article">
		<h1>Pagina non trovata</h1>
		<div class="qm-prose">
			<p>La pagina che cerchi non esiste o è stata spostata.</p>
			<p><a href="<?php echo esc_url( home_url( '/' ) ); ?>">Torna alla home</a></p>
		</div>
		<?php
		get_template_part(
			'parts/cards',
			null,
			array(
				'pages'      => qm_pages_with_template( QM_TPL_HUB ),
				'title'      => 'Categorie',
				'heading_id' => 'categorie',
			)
		);
		?>
	</article>
</main>
<?php
get_template_part( 'parts/footer' );
