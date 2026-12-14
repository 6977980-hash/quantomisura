<?php
/**
 * Breadcrumbs: Home > hub > page. The BreadcrumbList JSON-LD (inc/schema.php) uses the same trail.
 *
 * @package QuantoMisura
 */

defined( 'ABSPATH' ) || exit;

$qm_trail = qm_breadcrumbs();
if ( ! $qm_trail ) {
	return;
}
?>
<nav class="qm-crumbs" aria-label="Percorso">
	<ol>
		<?php foreach ( $qm_trail as $qm_crumb ) : ?>
		<li>
			<?php if ( '' !== $qm_crumb['url'] ) : ?>
			<a href="<?php echo esc_url( $qm_crumb['url'] ); ?>"><?php echo esc_html( $qm_crumb['label'] ); ?></a>
			<?php else : ?>
			<span aria-current="page"><?php echo esc_html( $qm_crumb['label'] ); ?></span>
			<?php endif; ?>
		</li>
		<?php endforeach; ?>
	</ol>
</nav>
