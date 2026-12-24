<?php

/**
 * @file plugins/generic/jatsWizard/classes/JatsFrontMeta.inc.php
 *
 * Helper para extraer, normalizar, fusionar y serializar todos los metadatos
 * del bloque <front> (revista, artículo, títulos, resúmenes, palabras clave,
 * publicación/número, historial editorial, licencia y portada) con soporte
 * multilingüe por locale de OJS.
 *
 * Compatible con PHP 7.3 / 7.4 y OJS 3.3.
 */

if (function_exists('import')) {
	import('classes.file.PublicFileManager');
}

class JatsFrontMeta
{
	const SCHEMA_VERSION = 1;

	/**
	 * Campos multilingües de texto plano (mapa locale => string).
	 */
	public static function getMultilingualTextFields()
	{
		return [
			'title',
			'subtitle',
			'abstract',
			'subject',
			'licenseText',
			'journalTitle',
			'journalAbbreviation',
		];
	}

	/**
	 * Campos simples (valor escalar string).
	 */
	public static function getScalarFields()
	{
		return [
			'articleType',
			'doi',
			'datePublished',
			'issueYear',
			'volume',
			'issue',
			'elocationId',
			'fpage',
			'lpage',
			'pageCount',
			'dateReceived',
			'dateRevised',
			'dateAccepted',
			'licenseUrl',
			'issueCoverUrl',
			'journalId',
			'printIssn',
			'onlineIssn',
			'publisherName',
		];
	}

	/**
	 * Tipos válidos habituales para el atributo @article-type de JATS.
	 */
	public static function getArticleTypeOptions()
	{
		return [
			'research-article',
			'review-article',
			'editorial',
			'case-report',
			'book-review',
			'brief-report',
			'letter',
			'correction',
			'retraction',
			'other',
		];
	}

	/**
	 * Decodifica una estructura jatsFrontMeta desde JSON string o array.
	 *
	 * @param mixed $raw
	 * @return array|null
	 */
	public static function parse($raw)
	{
		if (empty($raw)) {
			return null;
		}
		if (is_string($raw)) {
			$decoded = json_decode($raw, true);
			if (json_last_error() !== JSON_ERROR_NONE || !is_array($decoded)) {
				return null;
			}
			$raw = $decoded;
		}
		if (!is_array($raw)) {
			return null;
		}
		if (!isset($raw['title']) && !isset($raw['abstract']) && !isset($raw['doi']) && !isset($raw['journalTitle'])) {
			return null;
		}
		return self::normalize($raw);
	}

	/**
	 * Serializa la estructura normalizada a JSON UTF-8.
	 *
	 * @param array $data
	 * @param array $locales
	 * @return string
	 */
	public static function encode(array $data, array $locales = [])
	{
		return json_encode(self::normalize($data, $locales), JSON_UNESCAPED_UNICODE);
	}

	/**
	 * Extrae todos los metadatos del <front> desde los objetos vivos de OJS.
	 *
	 * @param Request $request
	 * @param Submission $submission
	 * @param array $supportedLocales Mapa locale => displayName
	 * @param string $effectiveLocale
	 * @param array $historyDates ['received' => ?, 'revised' => ?, 'accepted' => ?]
	 * @return array
	 */
	public static function extractFromOjs($request, $submission, array $supportedLocales = [], $effectiveLocale = 'es_ES', array $historyDates = [])
	{
		$localeKeys = array_keys($supportedLocales);
		if (empty($localeKeys)) {
			$localeKeys = [$effectiveLocale ?: 'es_ES'];
		}
		if ($effectiveLocale && !in_array($effectiveLocale, $localeKeys, true)) {
			$localeKeys[] = $effectiveLocale;
		}

		$journal = $request ? $request->getJournal() : null;
		$publication = $submission ? $submission->getCurrentPublication() : null;

		$issue = null;
		if ($publication && $publication->getData('issueId')) {
			$issueDao = DAORegistry::getDAO('IssueDAO');
			if ($issueDao) {
				$issue = $issueDao->getById($publication->getData('issueId'));
			}
		}

		// --- Journal meta ---
		$journalId = $request ? (string) $request->getRequestedJournalPath() : '';
		$journalTitleMap = self::extractLocalizedMap($journal ? $journal->getName(null) : [], $localeKeys, false);
		$journalAbbrevMap = self::extractLocalizedMap($journal ? $journal->getData('abbreviation', null) : [], $localeKeys, false);
		$printIssn = $journal ? self::cleanInlineText($journal->getData('printIssn')) : '';
		$onlineIssn = $journal ? self::cleanInlineText($journal->getData('onlineIssn')) : '';
		$publisherName = $journal ? self::cleanInlineText($journal->getData('publisherInstitution')) : '';

		// --- Article identification & categories ---
		$doi = $publication ? self::cleanInlineText($publication->getData('pub-id::doi')) : '';

		$subjectRaw = [];
		if ($publication) {
			$categoryDao = DAORegistry::getDAO('CategoryDAO');
			$categories = $categoryDao ? $categoryDao->getByPublicationId($publication->getId())->toArray() : [];
			if (!empty($categories)) {
				$catTitles = $categories[0]->getData('title', null);
				if (is_array($catTitles)) {
					$subjectRaw = $catTitles;
				} else {
					$subjectRaw[$effectiveLocale] = (string) $categories[0]->getLocalizedData('title');
				}
			} elseif ($submission) {
				$sectionDao = DAORegistry::getDAO('SectionDAO');
				$section = $sectionDao ? $sectionDao->getById($submission->getSectionId()) : null;
				if ($section) {
					$secTitles = $section->getTitle(null);
					if (is_array($secTitles)) {
						$subjectRaw = $secTitles;
					} else {
						$subjectRaw[$effectiveLocale] = (string) $section->getLocalizedTitle();
					}
				}
			}
		}
		$subjectMap = self::extractLocalizedMap($subjectRaw, $localeKeys, false);

		// --- Title, subtitle, abstract, keywords ---
		$titleRaw = $submission ? $submission->getTitle(null) : [];
		$subtitleRaw = $submission ? $submission->getSubtitle(null) : [];
		$abstractRaw = $submission ? $submission->getAbstract(null) : [];

		$titleMap = self::extractLocalizedMap($titleRaw, $localeKeys, 'inline');
		$subtitleMap = self::extractLocalizedMap($subtitleRaw, $localeKeys, 'inline');
		$abstractMap = self::extractLocalizedMap($abstractRaw, $localeKeys, 'richtext');

		$keywordsRaw = ($publication && is_array($publication->getData('keywords')))
			? $publication->getData('keywords')
			: [];
		$keywordsMap = self::normalizeKeywordsMap($keywordsRaw, $localeKeys);

		// --- Publication dates, issue & pagination ---
		$datePublished = self::formatDateYmd($submission ? $submission->getDatePublished() : '');
		if ($datePublished === '' && $publication) {
			$datePublished = self::formatDateYmd($publication->getData('datePublished'));
		}

		$issueYear = '';
		$volume = '';
		$issueNum = '';
		$issueCoverUrl = '';
		if (!empty($issue)) {
			$issueYearValue = $issue->getYear();
			if (empty($issueYearValue) && $issue->getDatePublished()) {
				$ymd = self::formatDateYmd($issue->getDatePublished());
				if ($ymd !== '') {
					$issueYearValue = substr($ymd, 0, 4);
				}
			}
			$issueYear = self::cleanInlineText($issueYearValue);
			$volume = self::cleanInlineText($issue->getVolume());
			$issueNum = self::cleanInlineText($issue->getNumber());

			$coverImage = $issue->getCoverImage($effectiveLocale);
			if (empty($coverImage) && $journal) {
				$coverImage = $issue->getCoverImage($journal->getPrimaryLocale());
			}
			if (!empty($coverImage) && $request) {
				$publicFileManager = new PublicFileManager();
				$issueCoverUrl = $request->getBaseUrl() . '/' . $publicFileManager->getContextFilesPath($issue->getJournalId()) . '/' . $coverImage;
			}
		}

		$elocationId = $publication ? self::cleanInlineText($publication->getData('elocationId')) : '';
		$rawStart = $publication ? trim((string) $publication->getStartingPage()) : '';
		$rawEnd = $publication ? trim((string) $publication->getEndingPage()) : '';
		$fpage = $rawStart;
		$lpage = $rawEnd;
		if ($elocationId === '' && $rawStart !== '' && $rawStart === $rawEnd) {
			$fpage = '1';
		}

		$savedPageCount = $publication ? self::cleanInlineText($publication->getData('pageCount')) : '';
		if ($savedPageCount !== '') {
			$pageCount = $savedPageCount;
		} else {
			$startPageNum = intval($rawStart);
			$endPageNum = intval($rawEnd);
			$articlePageCount = 0;
			if ($endPageNum > 0) {
				if ($startPageNum > 1 && $endPageNum > $startPageNum) {
					$articlePageCount = ($endPageNum - $startPageNum) + 1;
				} else {
					$articlePageCount = $endPageNum;
				}
			} else {
				$articlePageCount = $startPageNum;
			}
			$pageCount = $articlePageCount > 0 ? (string) $articlePageCount : '';
		}

		// --- History dates ---
		$dateReceived = self::formatDateYmd(
			isset($historyDates['received']) ? $historyDates['received'] : ($submission ? $submission->getDateSubmitted() : '')
		);
		$dateRevised = self::formatDateYmd(isset($historyDates['revised']) ? $historyDates['revised'] : '');
		$dateAccepted = self::formatDateYmd(isset($historyDates['accepted']) ? $historyDates['accepted'] : '');

		// --- Permissions / license ---
		$licenseUrl = '';
		if ($publication) {
			$licenseUrl = self::cleanInlineText($publication->getData('licenseUrl'));
		}
		if ($licenseUrl === '' && $journal) {
			$licenseUrl = self::cleanInlineText($journal->getData('licenseUrl'));
		}
		if ($licenseUrl === '') {
			$licenseUrl = 'https://creativecommons.org/licenses/by/4.0/';
		}

		$licenseTextMap = [];
		foreach ($localeKeys as $loc) {
			$licenseTextMap[$loc] = self::getDefaultLicenseText($loc);
		}

		return self::normalize([
			'version' => self::SCHEMA_VERSION,
			'articleType' => 'research-article',
			'title' => $titleMap,
			'subtitle' => $subtitleMap,
			'abstract' => $abstractMap,
			'keywords' => $keywordsMap,
			'subject' => $subjectMap,
			'doi' => $doi,
			'datePublished' => $datePublished,
			'issueYear' => $issueYear,
			'volume' => $volume,
			'issue' => $issueNum,
			'elocationId' => $elocationId,
			'fpage' => $fpage,
			'lpage' => $lpage,
			'pageCount' => $pageCount,
			'dateReceived' => $dateReceived,
			'dateRevised' => $dateRevised,
			'dateAccepted' => $dateAccepted,
			'licenseUrl' => $licenseUrl,
			'licenseText' => $licenseTextMap,
			'issueCoverUrl' => $issueCoverUrl,
			'journalId' => $journalId,
			'journalTitle' => $journalTitleMap,
			'journalAbbreviation' => $journalAbbrevMap,
			'printIssn' => $printIssn,
			'onlineIssn' => $onlineIssn,
			'publisherName' => $publisherName,
		], $localeKeys);
	}

	/**
	 * Fusiona una estructura guardada (jatsFrontMeta) sobre los valores extraídos de OJS.
	 * Si $saved es null, devuelve $ojsDefaults tal cual.
	 * Si $saved existe, respeta sus valores (incluso campos vaciados explícitamente),
	 * completando únicamente claves que no existieran en versiones anteriores del esquema.
	 *
	 * @param array|null $saved
	 * @param array $ojsDefaults
	 * @param array $locales
	 * @return array
	 */
	public static function resolve($saved, array $ojsDefaults, array $locales = [])
	{
		if (!is_array($saved)) {
			return self::normalize($ojsDefaults, $locales);
		}

		$ojsReadOnlyFields = ['doi', 'issueYear', 'volume', 'issue'];
		$merged = $ojsDefaults;
		foreach (self::getScalarFields() as $field) {
			if (in_array($field, $ojsReadOnlyFields, true)) {
				continue;
			}
			if (array_key_exists($field, $saved)) {
				$merged[$field] = $saved[$field];
			}
		}
		foreach (self::getMultilingualTextFields() as $field) {
			if (array_key_exists($field, $saved) && is_array($saved[$field])) {
				$merged[$field] = $saved[$field];
			}
		}
		if (array_key_exists('keywords', $saved) && is_array($saved['keywords'])) {
			$merged['keywords'] = $saved['keywords'];
		}
		$merged['version'] = self::SCHEMA_VERSION;

		return self::normalize($merged, $locales);
	}

	/**
	 * Normaliza y sanea una estructura de metadatos del front.
	 *
	 * @param array $payload
	 * @param array $locales Lista opcional de locales soportados para asegurar todas las claves
	 * @return array
	 */
	public static function normalize(array $payload, array $locales = [])
	{
		$out = [
			'version' => self::SCHEMA_VERSION,
		];

		foreach (self::getScalarFields() as $field) {
			$val = isset($payload[$field]) ? $payload[$field] : '';
			if (in_array($field, ['datePublished', 'dateReceived', 'dateRevised', 'dateAccepted'], true)) {
				$out[$field] = self::formatDateYmd($val);
			} else {
				$out[$field] = self::cleanInlineText($val);
			}
		}

		if ($out['articleType'] === '') {
			$out['articleType'] = 'research-article';
		}

		foreach (self::getMultilingualTextFields() as $field) {
			$mode = ($field === 'abstract') ? 'richtext' : 'inline';
			$rawMap = isset($payload[$field]) && is_array($payload[$field]) ? $payload[$field] : [];
			$out[$field] = self::extractLocalizedMap($rawMap, $locales, $mode);
		}

		$rawKeywords = isset($payload['keywords']) && is_array($payload['keywords']) ? $payload['keywords'] : [];
		$out['keywords'] = self::normalizeKeywordsMap($rawKeywords, $locales);

		return $out;
	}

	/**
	 * Devuelve el texto de licencia por defecto para un locale dado.
	 *
	 * @param string $locale
	 * @return string
	 */
	public static function getDefaultLicenseText($locale)
	{
		$lang = strtolower(substr((string) $locale, 0, 2));
		if ($lang === 'en') {
			return 'This is an open-access article distributed under the terms of the Creative Commons Attribution License.';
		}
		return 'Este es un artículo publicado en acceso abierto bajo una licencia Creative Commons';
	}

	/**
	 * Convierte un texto plano de resumen con saltos de línea a párrafos HTML <p>...</p> para OJS.
	 *
	 * @param string $plainText
	 * @return string
	 */
	public static function plainTextToOjsHtml($plainText)
	{
		$text = self::cleanMultilineText($plainText);
		if ($text === '') {
			return '';
		}
		$paragraphs = preg_split('/\n{2,}/', $text);
		$htmlParts = [];
		foreach ($paragraphs as $para) {
			$para = trim($para);
			if ($para === '') {
				continue;
			}
			$escaped = htmlspecialchars($para, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
			$escaped = str_replace("\n", '<br>', $escaped);
			$htmlParts[] = '<p>' . $escaped . '</p>';
		}
		return implode('', $htmlParts);
	}

	/**
	 * Sanea el HTML enriquecido del resumen permitiendo únicamente párrafos y
	 * los formatos básicos compatibles con OJS y JATS:
	 * <p>, <br>, <strong> (<b>), <em> (<i>), <sup>, <sub> y <a href="http(s)|mailto">.
	 *
	 * Si recibe texto plano sin etiquetas, lo convierte automáticamente a <p>...</p>.
	 * Si el contenido resultante no tiene texto visible, devuelve ''.
	 *
	 * @param mixed $value
	 * @return string
	 */
	public static function sanitizeAbstractHtml($value)
	{
		if ($value === null || is_array($value) || is_object($value)) {
			return '';
		}
		$raw = trim((string) $value);
		if ($raw === '') {
			return '';
		}

		// Texto plano sin etiquetas HTML -> envolver en párrafos <p>
		if (strpos($raw, '<') === false) {
			return self::plainTextToOjsHtml($raw);
		}

		$prevErrors = libxml_use_internal_errors(true);
		$dom = new DOMDocument('1.0', 'UTF-8');
		$wrapped = '<!DOCTYPE html><html><head><meta http-equiv="Content-Type" content="text/html; charset=utf-8"></head><body><div id="fm-abstract-root">' . $raw . '</div></body></html>';
		$loaded = @$dom->loadHTML($wrapped);
		libxml_clear_errors();
		libxml_use_internal_errors($prevErrors);

		if (!$loaded) {
			return self::plainTextToOjsHtml($raw);
		}

		$root = $dom->getElementById('fm-abstract-root');
		if (!$root) {
			return self::plainTextToOjsHtml($raw);
		}

		$paragraphs = [];
		$currentBuf = '';

		$flushBuffer = function () use (&$paragraphs, &$currentBuf) {
			$trimmed = self::trimHtmlEdges($currentBuf);
			if (self::hasVisibleText($trimmed)) {
				$paragraphs[] = '<p>' . $trimmed . '</p>';
			}
			$currentBuf = '';
		};

		$blockTags = ['p', 'div', 'li', 'blockquote', 'section', 'article', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6'];
		$dropTags = ['script', 'style', 'iframe', 'object', 'embed', 'noscript', 'svg', 'head', 'meta', 'title'];

		$collectInline = function (DOMNode $node) use (&$collectInline, $dropTags) {
			if ($node->nodeType === XML_TEXT_NODE) {
				$txt = str_replace("\xC2\xA0", ' ', (string) $node->nodeValue);
				$txt = preg_replace('/[\r\n\t]+/', ' ', $txt);
				return htmlspecialchars($txt, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
			}
			if ($node->nodeType !== XML_ELEMENT_NODE) {
				return '';
			}
			$tag = strtolower($node->nodeName);
			if (in_array($tag, $dropTags, true)) {
				return '';
			}
			if ($tag === 'br') {
				return '<br>';
			}

			$inner = '';
			foreach ($node->childNodes as $child) {
				$inner .= $collectInline($child);
			}

			if ($tag === 'b' || $tag === 'strong') {
				return self::hasVisibleText($inner) ? '<strong>' . $inner . '</strong>' : '';
			}
			if ($tag === 'i' || $tag === 'em') {
				return self::hasVisibleText($inner) ? '<em>' . $inner . '</em>' : '';
			}
			if ($tag === 'sup') {
				return self::hasVisibleText($inner) ? '<sup>' . $inner . '</sup>' : '';
			}
			if ($tag === 'sub') {
				return self::hasVisibleText($inner) ? '<sub>' . $inner . '</sub>' : '';
			}
			if ($tag === 'a') {
				$href = self::sanitizeHref($node->hasAttribute('href') ? $node->getAttribute('href') : '');
				if ($href !== '' && self::hasVisibleText($inner)) {
					return '<a href="' . htmlspecialchars($href, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8') . '">' . $inner . '</a>';
				}
				return $inner;
			}
			return $inner;
		};

		$walkBlocks = function (DOMNode $parent) use (&$walkBlocks, &$currentBuf, $flushBuffer, $collectInline, $blockTags, $dropTags) {
			foreach ($parent->childNodes as $child) {
				if ($child->nodeType === XML_ELEMENT_NODE) {
					$tag = strtolower($child->nodeName);
					if (in_array($tag, $dropTags, true)) {
						continue;
					}
					if (in_array($tag, $blockTags, true)) {
						$flushBuffer();
						$hasNestedBlock = false;
						foreach ($child->childNodes as $sub) {
							if ($sub->nodeType === XML_ELEMENT_NODE && in_array(strtolower($sub->nodeName), $blockTags, true)) {
								$hasNestedBlock = true;
								break;
							}
						}
						if ($hasNestedBlock) {
							$walkBlocks($child);
						} else {
							$buf = '';
							foreach ($child->childNodes as $sub) {
								$buf .= $collectInline($sub);
							}
							$currentBuf .= $buf;
							$flushBuffer();
						}
						continue;
					}
					if ($tag === 'ul' || $tag === 'ol') {
						$flushBuffer();
						$walkBlocks($child);
						continue;
					}
				}
				$currentBuf .= $collectInline($child);
			}
		};

		$walkBlocks($root);
		$flushBuffer();

		return implode('', $paragraphs);
	}

	/**
	 * Valida y normaliza una URL de enlace permitiendo únicamente http, https o mailto.
	 *
	 * @param string $href
	 * @return string
	 */
	public static function sanitizeHref($href)
	{
		$clean = trim((string) $href);
		if ($clean === '') {
			return '';
		}
		if (preg_match('/^(https?:\/\/|mailto:)/i', $clean)) {
			return $clean;
		}
		return '';
	}

	/**
	 * Comprueba si un fragmento HTML contiene texto visible no vacío.
	 *
	 * @param string $html
	 * @return bool
	 */
	private static function hasVisibleText($html)
	{
		$text = html_entity_decode(strip_tags((string) $html), ENT_QUOTES | ENT_HTML5, 'UTF-8');
		$text = str_replace("\xC2\xA0", ' ', $text);
		return trim($text) !== '';
	}

	/**
	 * Elimina espacios y saltos <br> sobrantes al inicio y final de un párrafo HTML.
	 *
	 * @param string $html
	 * @return string
	 */
	private static function trimHtmlEdges($html)
	{
		$html = trim((string) $html);
		$html = preg_replace('/^(?:\s|<br\s*\/?>)+/i', '', $html);
		$html = preg_replace('/(?:\s|<br\s*\/?>)+$/i', '', $html);
		return trim((string) $html);
	}

	/**
	 * Limpia una cadena de texto de una sola línea (quita etiquetas HTML, decodifica entidades y colapsa espacios).
	 *
	 * @param mixed $value
	 * @return string
	 */
	public static function cleanInlineText($value)
	{
		if ($value === null || is_array($value) || is_object($value)) {
			return '';
		}
		$text = strip_tags((string) $value);
		$text = html_entity_decode($text, ENT_QUOTES | ENT_HTML5, 'UTF-8');
		$text = str_replace("\xC2\xA0", ' ', $text);
		$text = preg_replace('/\s+/u', ' ', $text);
		return trim((string) $text);
	}

	/**
	 * Limpia un texto multilínea (como el resumen) preservando saltos de párrafo.
	 *
	 * @param mixed $value
	 * @return string
	 */
	public static function cleanMultilineText($value)
	{
		if ($value === null || is_array($value) || is_object($value)) {
			return '';
		}
		$text = (string) $value;
		$text = str_replace(["\r\n", "\r"], "\n", $text);
		$text = preg_replace('#</p>\s*<p[^>]*>#i', "\n\n", $text);
		$text = preg_replace('#<br\s*/?>#i', "\n", $text);
		$text = strip_tags($text);
		$text = html_entity_decode($text, ENT_QUOTES | ENT_HTML5, 'UTF-8');
		$text = str_replace("\xC2\xA0", ' ', $text);

		$lines = explode("\n", $text);
		$cleanedLines = [];
		foreach ($lines as $line) {
			$cleanedLines[] = trim((string) preg_replace('/[ \t]+/u', ' ', $line));
		}
		$joined = implode("\n", $cleanedLines);
		$joined = preg_replace('/\n{3,}/', "\n\n", $joined);
		return trim((string) $joined);
	}

	/**
	 * Formatea cualquier fecha/datetime reconocible a YYYY-MM-DD, o '' si no es válida.
	 *
	 * @param mixed $value
	 * @return string
	 */
	public static function formatDateYmd($value)
	{
		$raw = trim((string) $value);
		if ($raw === '') {
			return '';
		}
		if (preg_match('/^(\d{4}-\d{2}-\d{2})/', $raw, $m)) {
			return $m[1];
		}
		try {
			$dt = new DateTime($raw);
			return $dt->format('Y-m-d');
		} catch (Exception $e) {
			return '';
		}
	}

	/**
	 * Extrae y normaliza un mapa multilingüe locale => string asegurando las claves de $locales.
	 *
	 * @param mixed $raw
	 * @param array $locales
	 * @param string|bool $mode 'inline', 'multiline' o 'richtext'
	 * @return array
	 */
	private static function extractLocalizedMap($raw, array $locales = [], $mode = 'inline')
	{
		if ($mode === true) {
			$mode = 'multiline';
		} elseif ($mode === false) {
			$mode = 'inline';
		}

		$result = [];
		foreach ($locales as $loc) {
			$locStr = trim((string) $loc);
			if ($locStr !== '') {
				$result[$locStr] = '';
			}
		}

		if (is_array($raw)) {
			foreach ($raw as $loc => $val) {
				$locStr = trim((string) $loc);
				if ($locStr === '') {
					continue;
				}
				if ($mode === 'richtext') {
					$cleaned = self::sanitizeAbstractHtml($val);
				} elseif ($mode === 'multiline') {
					$cleaned = self::cleanMultilineText($val);
				} else {
					$cleaned = self::cleanInlineText($val);
				}
				if ($cleaned !== '' || array_key_exists($locStr, $result)) {
					$result[$locStr] = $cleaned;
				}
			}
		}

		return $result;
	}

	/**
	 * Normaliza un mapa multilingüe de palabras clave locale => string[].
	 *
	 * @param mixed $raw
	 * @param array $locales
	 * @return array
	 */
	private static function normalizeKeywordsMap($raw, array $locales = [])
	{
		$result = [];
		foreach ($locales as $loc) {
			$locStr = trim((string) $loc);
			if ($locStr !== '') {
				$result[$locStr] = [];
			}
		}

		if (is_array($raw)) {
			foreach ($raw as $loc => $items) {
				$locStr = trim((string) $loc);
				if ($locStr === '') {
					continue;
				}
				$list = [];
				if (is_string($items)) {
					$items = preg_split('/\s*;\s*/', $items);
				}
				if (is_array($items)) {
					foreach ($items as $kw) {
						$cleanKw = self::cleanInlineText($kw);
						if ($cleanKw !== '' && !in_array($cleanKw, $list, true)) {
							$list[] = $cleanKw;
						}
					}
				}
				if (!empty($list) || array_key_exists($locStr, $result)) {
					$result[$locStr] = $list;
				}
			}
		}

		return $result;
	}
}
