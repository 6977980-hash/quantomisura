<?php
/**
 * JSON-LD (SPEC §6): one @graph per page.
 *
 * - Sitewide: Organization + WebSite, and the author Person (also the Organization's founder)
 *   when content/site.json names one.
 * - Every page: WebPage (CollectionPage for hubs; + FAQPage when the page has a
 *   "Domande frequenti" section with H3 questions) and BreadcrumbList (same trail as the
 *   visible breadcrumbs, from qm_breadcrumbs()).
 * - "Misura" pages: Article with dateModified from front matter "checked" and a real author.
 *   The author is the Person in content/site.json; while that is empty the Organization is
 *   the author (never an invented person). No ratings or reviews anywhere.
 * - Pages with the "Ci sta?" tool: WebApplication.
 *
 * @package QuantoMisura
 */

defined( 'ABSPATH' ) || exit;

/**
 * Stable node ids.
 *
 * @param string $name Node name (organization, website).
 * @return string
 */
function qm_schema_id( $name ) {
	return home_url( '/#' . $name );
}

/**
 * Organization node.
 *
 * @return array<string,mixed>
 */
function qm_schema_organization() {
	$site = qm_site();
	$node = array(
		'@type' => 'Organization',
		'@id'   => qm_schema_id( 'organization' ),
		'name'  => $site['name'],
		'url'   => home_url( '/' ),
	);
	$logo = '' !== $site['logo'] ? QM_DIR . '/' . ltrim( $site['logo'], '/' ) : '';
	$size = '' !== $logo && is_readable( $logo ) ? wp_getimagesize( $logo ) : false;
	if ( $size ) {
		$node['logo'] = array(
			'@type'  => 'ImageObject',
			'@id'    => qm_schema_id( 'logo' ),
			'url'    => QM_URI . '/' . ltrim( $site['logo'], '/' ),
			'width'  => (int) $size[0],
			'height' => (int) $size[1],
		);
	}
	if ( $site['same_as'] ) {
		$node['sameAs'] = $site['same_as'];
	}
	if ( '' !== $site['author']['name'] ) {
		$node['founder'] = array( '@id' => qm_schema_id( 'author' ) );
	}
	return $node;
}

/**
 * WebSite node (no SearchAction: the site has no search).
 *
 * @return array<string,mixed>
 */
function qm_schema_website() {
	$node    = array(
		'@type'      => 'WebSite',
		'@id'        => qm_schema_id( 'website' ),
		'url'        => home_url( '/' ),
		'name'       => qm_site()['name'],
		'inLanguage' => 'it-IT',
		'publisher'  => array( '@id' => qm_schema_id( 'organization' ) ),
	);
	$tagline = trim( (string) get_bloginfo( 'description' ) );
	if ( '' !== $tagline ) {
		$node['description'] = $tagline;
	}
	return $node;
}

/**
 * Author of the articles: the real Person from content/site.json, else the Organization.
 *
 * @return array<string,mixed>
 */
function qm_schema_author() {
	$author = qm_site()['author'];
	if ( '' === $author['name'] ) {
		return array( '@id' => qm_schema_id( 'organization' ) );
	}
	$node = array(
		'@type' => 'Person',
		'@id'   => qm_schema_id( 'author' ),
		'name'  => $author['name'],
	);
	if ( '' !== $author['job_title'] ) {
		$node['jobTitle'] = $author['job_title'];
	}
	$page = qm_page_by_slug( $author['page'] );
	if ( $page ) {
		$node['url'] = (string) get_permalink( $page );
	}
	if ( $author['same_as'] ) {
		$node['sameAs'] = $author['same_as'];
	}
	$node['worksFor'] = array( '@id' => qm_schema_id( 'organization' ) );
	return $node;
}

/**
 * FAQ pairs from a page body: H3 questions under the H2 "Domande frequenti" (or "FAQ").
 * Answers are the plain text between one H3 and the next H3/H2.
 *
 * @param string $html Page body HTML.
 * @return array<int,array{q:string,a:string}>
 */
function qm_faq_pairs( $html ) {
	if ( ! preg_match( '#<h2[^>]*>\s*(?:Domande\s+frequenti|FAQ)\b.*?</h2>(.*?)(?=<h2[\s>]|$)#is', $html, $section ) ) {
		return array();
	}
	$parts = preg_split( '#<h3[^>]*>(.*?)</h3>#is', $section[1], -1, PREG_SPLIT_DELIM_CAPTURE );
	$pairs = array();
	if ( ! is_array( $parts ) ) {
		return $pairs;
	}
	$count = count( $parts );
	for ( $i = 1; $i + 1 < $count; $i += 2 ) {
		$question = qm_plain_text( $parts[ $i ] );
		$answer   = qm_plain_text( $parts[ $i + 1 ] );
		if ( '' !== $question && '' !== $answer ) {
			$pairs[] = array(
				'q' => $question,
				'a' => $answer,
			);
		}
	}
	return $pairs;
}

/**
 * HTML fragment -> one line of plain text.
 *
 * @param string $html HTML.
 * @return string
 */
function qm_plain_text( $html ) {
	$html = (string) preg_replace( '#<!--.*?-->#s', '', $html );
	$text = html_entity_decode( wp_strip_all_tags( $html ), ENT_QUOTES | ENT_HTML5, 'UTF-8' );
	return trim( (string) preg_replace( '/\s+/u', ' ', $text ) );
}

/**
 * BreadcrumbList node from the visible trail (every item has a URL; the last is the page).
 *
 * @param string $canonical Canonical URL of the page.
 * @return array<string,mixed>|null
 */
function qm_schema_breadcrumbs( $canonical ) {
	$trail = qm_breadcrumbs();
	if ( ! $trail ) {
		return null;
	}
	$items = array();
	foreach ( $trail as $i => $crumb ) {
		$items[] = array(
			'@type'    => 'ListItem',
			'position' => $i + 1,
			'name'     => wp_strip_all_tags( $crumb['label'] ),
			'item'     => '' !== $crumb['url'] ? $crumb['url'] : $canonical,
		);
	}
	return array(
		'@type'           => 'BreadcrumbList',
		'@id'             => $canonical . '#breadcrumb',
		'itemListElement' => $items,
	);
}

/**
 * The page prints the "Ci sta?" tool (home and misura pages).
 *
 * @return bool
 */
function qm_page_has_tool() {
	return is_front_page() || ( is_page() && QM_TPL_MISURA === get_page_template_slug( get_queried_object_id() ) );
}

/**
 * WebApplication node for the tool.
 *
 * @param string $canonical Canonical URL of the page.
 * @return array<string,mixed>
 */
function qm_schema_tool( $canonical ) {
	$item        = is_front_page() ? '' : (string) get_post_meta( get_queried_object_id(), '_qm_item', true );
	$type        = qm_tool_parse_item( $item )['type'];
	$types       = qm_tool_types();
	$name        = '' !== $type && isset( $types[ $type ] ) ? 'Ci sta? – ' . $types[ $type ] : 'Ci sta?';
	$description = 'Controlla se una misura standard entra nel tuo spazio: inserisci le misure in centimetri e vedi lo spazio libero.';
	if ( QM_PLANNER_ITEM === $item ) {
		$name        = 'Pianta della camera da letto';
		$description = 'Disegna la camera in scala, trascina letto, comodini, armadio, scrivania e porta e controlla i passaggi.';
	}
	return array(
		'@type'               => 'WebApplication',
		'@id'                 => $canonical . '#tool',
		'name'                => $name,
		'url'                 => $canonical,
		'description'         => $description,
		'applicationCategory' => 'UtilitiesApplication',
		'operatingSystem'     => 'Tutti (browser web)',
		'browserRequirements' => 'Richiede JavaScript',
		'isAccessibleForFree' => true,
		'inLanguage'          => 'it-IT',
		'publisher'           => array( '@id' => qm_schema_id( 'organization' ) ),
	);
}

/**
 * Dataset node for a page that publishes a data study (front matter "dataset", SPEC §6).
 * Facts come from data/studies/<name>.json; null when the page has none or the file is missing.
 *
 * @param int    $id        Page id.
 * @param string $canonical Canonical URL of the page.
 * @param string $description Page meta description.
 * @return array<string,mixed>|null
 */
function qm_schema_dataset( $id, $canonical, $description ) {
	$name = sanitize_key( (string) get_post_meta( $id, '_qm_dataset', true ) );
	$file = QM_DIR . '/data/studies/' . $name . '.json';
	if ( '' === $name || ! is_readable( $file ) ) {
		return null;
	}
	$study = json_decode( (string) file_get_contents( $file ), true ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- local theme file.
	if ( ! is_array( $study ) || empty( $study['title'] ) || ( empty( $study['beds'] ) && empty( $study['models'] ) ) ) {
		return null;
	}
	$author = qm_schema_author();
	$node   = array(
		'@type'               => 'Dataset',
		'@id'                 => $canonical . '#dataset',
		'name'                => (string) $study['title'],
		'description'         => '' !== $description ? $description : (string) $study['title'],
		'url'                 => $canonical,
		'inLanguage'          => 'it-IT',
		'isAccessibleForFree' => true,
		'creator'             => array( '@id' => $author['@id'] ),
		'publisher'           => array( '@id' => qm_schema_id( 'organization' ) ),
		'spatialCoverage'     => 'Italia',
		'variableMeasured'    => array_map( 'strval', (array) ( $study['variables'] ?? array() ) ),
		'mainEntityOfPage'    => array( '@id' => $canonical . '#webpage' ),
	);
	if ( ! empty( $study['checked'] ) ) {
		$node['dateModified']     = (string) $study['checked'];
		$node['temporalCoverage'] = (string) $study['checked'];
	}
	if ( ! empty( $study['license'] ) ) {
		$node['license'] = esc_url_raw( (string) $study['license'] );
	}
	if ( ! empty( $study['source']['name'] ) ) {
		$node['creditText'] = 'Dati: ' . (string) $study['source']['name'] . ', Commissione europea';
		if ( ! empty( $study['source']['url'] ) ) {
			$node['isBasedOn'] = esc_url_raw( (string) $study['source']['url'] );
		}
	}
	// Fixed-version file (commit URL) so the cited data never changes; the moving "main" file is the fallback.
	$versions = json_decode( (string) file_get_contents( QM_DIR . '/data/study-versions.json' ), true ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- local theme file.
	$version  = $versions['studies'][ $name ] ?? array();
	if ( ! empty( $version['date'] ) ) {
		$node['version'] = (string) $version['date'];
	}
	$download = (string) ( $version['url'] ?? $study['download'] ?? '' );
	if ( '' !== $download ) {
		$node['distribution'] = array(
			'@type'          => 'DataDownload',
			'encodingFormat' => 'application/json',
			'contentUrl'     => esc_url_raw( $download ),
		);
	}
	return $node;
}

/**
 * The whole @graph for the current request (empty on 404 and non-page requests).
 *
 * @return array<int,array<string,mixed>>
 */
function qm_schema_graph() {
	$canonical = qm_canonical_url();
	if ( '' === $canonical ) {
		return array();
	}
	if ( ! is_singular() ) {
		// Front page without a static page (latest posts): identity + tool only.
		if ( ! is_front_page() ) {
			return array();
		}
		$author = qm_schema_author();
		return array_merge(
			array( qm_schema_organization(), qm_schema_website() ),
			isset( $author['@type'] ) ? array( $author ) : array(),
			array( qm_schema_tool( $canonical ) )
		);
	}
	$id       = get_queried_object_id();
	$template = (string) get_page_template_slug( $id );
	$graph    = array( qm_schema_organization(), qm_schema_website() );
	$author   = qm_schema_author();
	if ( isset( $author['@type'] ) ) {
		$graph[] = $author; // On every page: the Organization's founder points to it.
	}

	$page_type   = QM_TPL_HUB === $template ? 'CollectionPage' : 'WebPage';
	$webpage     = array(
		'@type'      => $page_type,
		'@id'        => $canonical . '#webpage',
		'url'        => $canonical,
		'name'       => is_front_page() ? qm_document_title() : wp_strip_all_tags( get_the_title( $id ) ),
		'isPartOf'   => array( '@id' => qm_schema_id( 'website' ) ),
		'inLanguage' => 'it-IT',
	);
	$description = qm_meta_description();
	if ( '' !== $description ) {
		$webpage['description'] = $description;
	}
	$webpage['datePublished'] = (string) get_post_time( 'c', true, $id );
	$webpage['dateModified']  = qm_modified_iso( $id );
	$image                    = qm_seo_image();
	if ( $image && '' !== (string) get_post_meta( $id, '_qm_image', true ) ) {
		$webpage['primaryImageOfPage'] = array(
			'@type'  => 'ImageObject',
			'url'    => $image['url'],
			'width'  => $image['width'],
			'height' => $image['height'],
		);
	}

	$faq = qm_faq_pairs( (string) get_post_field( 'post_content', $id ) );
	if ( $faq ) {
		$webpage['@type']      = array( $page_type, 'FAQPage' );
		$webpage['mainEntity'] = array_map(
			static fn( $pair ) => array(
				'@type'          => 'Question',
				'name'           => $pair['q'],
				'acceptedAnswer' => array(
					'@type' => 'Answer',
					'text'  => $pair['a'],
				),
			),
			$faq
		);
	}

	$breadcrumbs = qm_schema_breadcrumbs( $canonical );
	if ( $breadcrumbs ) {
		$webpage['breadcrumb'] = array( '@id' => $breadcrumbs['@id'] );
	}
	$graph[] = $webpage;
	if ( $breadcrumbs ) {
		$graph[] = $breadcrumbs;
	}

	if ( QM_TPL_MISURA === $template && ! is_front_page() ) {
		$article = array(
			'@type'            => 'Article',
			'@id'              => $canonical . '#article',
			'headline'         => qm_shorten( wp_strip_all_tags( get_the_title( $id ) ), 110 ),
			'mainEntityOfPage' => array( '@id' => $canonical . '#webpage' ),
			'isPartOf'         => array( '@id' => $canonical . '#webpage' ),
			'author'           => isset( $author['@type'] ) ? array( '@id' => $author['@id'] ) : $author,
			'publisher'        => array( '@id' => qm_schema_id( 'organization' ) ),
			'datePublished'    => $webpage['datePublished'],
			'dateModified'     => $webpage['dateModified'],
			'inLanguage'       => 'it-IT',
		);
		if ( '' !== $description ) {
			$article['description'] = $description;
		}
		if ( isset( $webpage['primaryImageOfPage'] ) ) {
			$article['image'] = $webpage['primaryImageOfPage']['url'];
		}
		$graph[] = $article;
	}

	$dataset = qm_schema_dataset( $id, $canonical, $description );
	if ( $dataset ) {
		$graph[] = $dataset;
	}

	if ( qm_page_has_tool() ) {
		$graph[] = qm_schema_tool( $canonical );
	}
	return $graph;
}

/**
 * Print the JSON-LD script.
 */
function qm_print_schema() {
	$graph = qm_schema_graph();
	if ( ! $graph ) {
		return;
	}
	$json = wp_json_encode(
		array(
			'@context' => 'https://schema.org',
			'@graph'   => $graph,
		),
		JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_HEX_TAG
	);
	if ( $json ) {
		echo '<script type="application/ld+json">' . $json . "</script>\n"; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- JSON with < and > hex-escaped.
	}
}
add_action( 'wp_head', 'qm_print_schema', 3 );
