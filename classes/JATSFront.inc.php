<?php

if (function_exists('import')) {
	import('classes.file.PublicFileManager');
	import('plugins.generic.jatsWizard.classes.JatsAffiliations');
	import('plugins.generic.jatsWizard.classes.JatsFrontMeta');
} else {
	require_once __DIR__ . '/JatsAffiliations.inc.php';
	require_once __DIR__ . '/JatsFrontMeta.inc.php';
}

class JATSFront extends DOMDocument
{

	const DOCUMENT_PUBLICID = "-//NLM//DTD JATS (Z39.96) Journal Publishing DTD v1.1 20151215//EN";
	const DOCUMENT_SYSTEMID = "https://jats.nlm.nih.gov/publishing/1.1/JATS-journalpublishing1.dtd";
	const ARTICLE_ATTRIBUTES = [
		'dtd-version' => '1.1',
	];
	const SPECIFIC_USES = [
		'scielo' => ['specific-use' => 'sps-1.9']
	];
	/* @var $article \DOMElement */
	var $article;

	/* @var $front \DOMElement */
	var $front;

	/* @var $body \DOMElement */
	var $body;

	/* @var $back \DOMElement */
	var $back;

	var $specificUse;
	public function __construct($specificUse = null, $pathToFile = null)
	{
		parent::__construct('1.0', 'utf-8');
		$this->preserveWhiteSpace = false;
		$this->formatOutput = true;


		$this->specificUse = $specificUse;
		if ($pathToFile) {

			$this->load($pathToFile);
			$this->article = $this->getElementsByTagName('article')->item(0);
			$this->front = $this->getElementsByTagName('front')->item(0);
			$this->body = $this->getElementsByTagName('body')->item(0);
			$this->back = $this->getElementsByTagName('back')->item(0);

			if ($this->specificUse === null && $this->article && $this->article->hasAttribute('specific-use')) {
				$existingSpecificUse = $this->article->getAttribute('specific-use');
				foreach (self::SPECIFIC_USES as $useKey => $attrs) {
					if (isset($attrs['specific-use']) && $attrs['specific-use'] === $existingSpecificUse) {
						$this->specificUse = $useKey;
						break;
					}
				}
			}
		} else {
			$this->setBasicStructure();
		}
	}

	public function getJatsFile(string $pathToFile)
	{
		$this->save($pathToFile);
	}

	public function loadFile(string $pathToFile)
	{
		$this->load($pathToFile);
	}
	public function removeEmptyNodes()
	{
		$nodes = ['person-group'];
		$xpath = new DOMXPath($this);
		foreach ($nodes as $nodeName) {
			foreach ($xpath->query("//{$nodeName}[not(node())]") as $emptyNode) {
				$emptyNode->parentNode->removeChild($emptyNode);
			}
		}
	}
	public function adjustSpecificUse()
	{
		if ($this->specificUse != 'scielo') {
			// Borrar todos los elementos <mixed-citation> que se encuentren dentro de las referencias que hay en el back
			$refs = $this->back->getElementsByTagName('ref');
			foreach ($refs as $ref) {
				$mixedCitations = $ref->getElementsByTagName('mixed-citation');
				if ($mixedCitations->length > 0 and $mixedCitations->item(0) instanceof \DOMElement)
					$ref->removeChild($mixedCitations->item(0));
			}
		}
	}
	/**
	 * Resuelve el locale efectivo del documento JATS (override de sesión o locale del envío).
	 *
	 * @param Submission|null $submission
	 * @param string|null $targetLocale
	 * @return string
	 */
	private function resolveTargetLocale($submission = null, $targetLocale = null)
	{
		$locale = trim((string) $targetLocale);
		if ($locale !== '') {
			return $locale;
		}
		if ($submission && method_exists($submission, 'getLocale')) {
			$subLocale = trim((string) $submission->getLocale());
			if ($subLocale !== '') {
				return $subLocale;
			}
		}
		return 'es_ES';
	}

	public function ensureArticleAttributes($submission = null, $targetLocale = null, $articleType = null)
	{
		$this->article->setAttributeNS(
			"http://www.w3.org/2000/xmlns/",
			"xmlns:xlink",
			"http://www.w3.org/1999/xlink"
		);
		foreach (self::ARTICLE_ATTRIBUTES as $key => $value)
			$this->article->setAttribute($key, $value);
		if ($submission || trim((string) $targetLocale) !== '') {
			$effectiveLocale = $this->resolveTargetLocale($submission, $targetLocale);
			$this->article->setAttribute('xml:lang', substr($effectiveLocale, 0, 2));
		}

		$resolvedArticleType = trim((string) $articleType);
		if ($resolvedArticleType === '' && $this->article->hasAttribute('article-type')) {
			$resolvedArticleType = trim((string) $this->article->getAttribute('article-type'));
		}
		if ($resolvedArticleType === '') {
			$resolvedArticleType = 'research-article';
		}
		$this->article->setAttribute('article-type', $resolvedArticleType);

		$this->article->removeAttribute('specific-use');
		if ($this->specificUse && array_key_exists($this->specificUse, self::SPECIFIC_USES)) {
			foreach (self::SPECIFIC_USES[$this->specificUse] as $key => $value)
				$this->article->setAttribute($key, $value);
		}
	}
	private function setBasicStructure()
	{
		// Doctype
		$impl = new \DOMImplementation();
		$this->appendChild($impl->createDocumentType("article", self::DOCUMENT_PUBLICID, self::DOCUMENT_SYSTEMID));
		$this->article = $this->createElement('article');
		$this->ensureArticleAttributes();

		$this->appendChild($this->article);

		$this->front = $this->createElement('front');
		$this->article->appendChild($this->front);

		$this->body = $this->createElement('body');
		$this->article->appendChild($this->body);

		$this->back = $this->createElement('back');
		$this->article->appendChild($this->back);
	}
	/**
	 * Limpia el texto proveniente de OJS para su inserción segura en XML:
	 * 1. Elimina etiquetas HTML (opcional pero por defecto true)
	 * 2. Decodifica entidades HTML a sus equivalentes UTF-8 reales (ej. &nbsp; a U+00A0)
	 * 3. Re-codifica caracteres especiales XML (<, >, &, ', ")
	 */
	private function cleanOjsText($text, $stripTags = true)
	{
		$text = (string) $text;
		if ($stripTags) {
			$text = strip_tags($text);
		}
		$text = html_entity_decode($text, ENT_QUOTES | ENT_HTML5, 'UTF-8');
		return htmlspecialchars($text, ENT_XML1 | ENT_QUOTES, 'UTF-8');
	}

	/**
	 * Devuelve las fechas del historial editorial calculadas desde OJS
	 * (received, revised, accepted) para su reutilización en el formulario de metadatos.
	 *
	 * @param Submission $submission
	 * @return array
	 */
	public function extractHistoryDates(Submission $submission)
	{
		$dateSubmitted = $submission->getDateSubmitted();
		$dateAccepted = $this->getAcceptanceDate($submission);
		$dateRevised = $this->getRevisionDate($submission, $dateAccepted);
		return [
			'received' => $dateSubmitted,
			'revised' => $dateRevised,
			'accepted' => $dateAccepted,
		];
	}

	/**
	 * Obtiene el valor para el locale preferido en un mapa multilingüe,
	 * con fallback al locale del envío o al primer valor no vacío.
	 *
	 * @param array $map
	 * @param string $preferredLocale
	 * @param string|null $fallbackLocale
	 * @return array [locale => string, value => string]
	 */
	private function pickLocalizedEntry(array $map, $preferredLocale, $fallbackLocale = null)
	{
		if (isset($map[$preferredLocale]) && trim((string) $map[$preferredLocale]) !== '') {
			return ['locale' => $preferredLocale, 'value' => (string) $map[$preferredLocale]];
		}
		if ($fallbackLocale && isset($map[$fallbackLocale]) && trim((string) $map[$fallbackLocale]) !== '') {
			return ['locale' => $fallbackLocale, 'value' => (string) $map[$fallbackLocale]];
		}
		foreach ($map as $loc => $val) {
			if (trim((string) $val) !== '') {
				return ['locale' => (string) $loc, 'value' => (string) $val];
			}
		}
		return ['locale' => $preferredLocale, 'value' => ''];
	}

	/**
	 * Añade uno o varios párrafos <p> dentro de un contenedor (<abstract> / <trans-abstract>)
	 * preservando los formatos inline básicos de OJS en sus equivalentes JATS:
	 * <bold>, <italic>, <sup>, <sub> y <ext-link ext-link-type="uri" xlink:href="...">.
	 *
	 * @param DOMElement $container
	 * @param string $htmlOrText
	 */
	private function appendAbstractParagraphs(DOMElement $container, $htmlOrText)
	{
		$sanitizedHtml = JatsFrontMeta::sanitizeAbstractHtml($htmlOrText);
		if ($sanitizedHtml === '') {
			$container->appendChild($this->createElement('p', ''));
			return;
		}

		$prevErrors = libxml_use_internal_errors(true);
		$htmlDom = new DOMDocument('1.0', 'UTF-8');
		$wrapped = '<!DOCTYPE html><html><head><meta http-equiv="Content-Type" content="text/html; charset=utf-8"></head><body><div id="jats-abs-root">' . $sanitizedHtml . '</div></body></html>';
		$loaded = @$htmlDom->loadHTML($wrapped);
		libxml_clear_errors();
		libxml_use_internal_errors($prevErrors);

		$root = $loaded ? $htmlDom->getElementById('jats-abs-root') : null;
		if (!$root) {
			$container->appendChild($this->createElement('p', $this->cleanOjsText($htmlOrText)));
			return;
		}

		$added = 0;
		foreach ($root->childNodes as $pNode) {
			if ($pNode->nodeType !== XML_ELEMENT_NODE || strtolower($pNode->nodeName) !== 'p') {
				continue;
			}
			$jatsP = $this->createElement('p');
			$this->appendHtmlInlineNodesAsJats($jatsP, $pNode);
			if (trim($jatsP->textContent) !== '') {
				$container->appendChild($jatsP);
				$added++;
			}
		}

		if ($added === 0) {
			$container->appendChild($this->createElement('p', ''));
		}
	}

	/**
	 * Convierte recursivamente los nodos inline HTML permitidos a nodos JATS.
	 *
	 * @param DOMElement $jatsParent
	 * @param DOMNode $htmlParent
	 */
	private function appendHtmlInlineNodesAsJats(DOMElement $jatsParent, DOMNode $htmlParent)
	{
		foreach ($htmlParent->childNodes as $child) {
			if ($child->nodeType === XML_TEXT_NODE) {
				$jatsParent->appendChild($this->createTextNode((string) $child->nodeValue));
				continue;
			}
			if ($child->nodeType !== XML_ELEMENT_NODE) {
				continue;
			}
			$tag = strtolower($child->nodeName);
			if ($tag === 'strong' || $tag === 'b') {
				$el = $this->createElement('bold');
				$this->appendHtmlInlineNodesAsJats($el, $child);
				$jatsParent->appendChild($el);
			} elseif ($tag === 'em' || $tag === 'i') {
				$el = $this->createElement('italic');
				$this->appendHtmlInlineNodesAsJats($el, $child);
				$jatsParent->appendChild($el);
			} elseif ($tag === 'sup') {
				$el = $this->createElement('sup');
				$this->appendHtmlInlineNodesAsJats($el, $child);
				$jatsParent->appendChild($el);
			} elseif ($tag === 'sub') {
				$el = $this->createElement('sub');
				$this->appendHtmlInlineNodesAsJats($el, $child);
				$jatsParent->appendChild($el);
			} elseif ($tag === 'a') {
				$href = JatsFrontMeta::sanitizeHref($child->hasAttribute('href') ? $child->getAttribute('href') : '');
				if ($href !== '') {
					$el = $this->createElement('ext-link');
					$el->setAttribute('ext-link-type', 'uri');
					$el->setAttribute('xlink:href', $href);
					$this->appendHtmlInlineNodesAsJats($el, $child);
					$jatsParent->appendChild($el);
				} else {
					$this->appendHtmlInlineNodesAsJats($jatsParent, $child);
				}
			} elseif ($tag === 'br') {
				$jatsParent->appendChild($this->createTextNode(' '));
			} else {
				$this->appendHtmlInlineNodesAsJats($jatsParent, $child);
			}
		}
	}

	public function setDocumentMeta(Request $request, Submission $submission, $fallbackAffiliations = null, $targetLocale = null, $fallbackFrontMeta = null)
	{
		$effectiveLocale = $this->resolveTargetLocale($submission, $targetLocale);
		$effectiveLang = substr($effectiveLocale, 0, 2);
		$submissionLocale = method_exists($submission, 'getLocale') ? (string) $submission->getLocale() : $effectiveLocale;

		$journal = $request->getJournal();
		$supportedLocales = [];
		if ($journal && method_exists($journal, 'getSupportedSubmissionLocaleNames')) {
			$supportedLocales = (array) $journal->getSupportedSubmissionLocaleNames();
		}
		if (empty($supportedLocales)) {
			$supportedLocales[$effectiveLocale] = $effectiveLocale;
		}
		$localeKeys = array_keys($supportedLocales);

		$historyDates = $this->extractHistoryDates($submission);
		$ojsDefaults = JatsFrontMeta::extractFromOjs($request, $submission, $supportedLocales, $effectiveLocale, $historyDates);

		$article = $submission->getCurrentPublication();
		$savedFrontMeta = JatsFrontMeta::parse($article ? $article->getData('jatsFrontMeta') : null);
		if ($savedFrontMeta === null && !empty($fallbackFrontMeta)) {
			$savedFrontMeta = JatsFrontMeta::parse($fallbackFrontMeta);
		}
		$meta = JatsFrontMeta::resolve($savedFrontMeta, $ojsDefaults, $localeKeys);

		$this->ensureArticleAttributes($submission, $effectiveLocale, $meta['articleType'] ?? 'research-article');

		// Ensure <front> node exists and delete all previous children
		if (!$this->front && $this->article) {
			$this->front = $this->createElement('front');
			$this->article->insertBefore($this->front, $this->article->firstChild);
		}
		while ($this->front->hasChildNodes()) {
			$this->front->removeChild($this->front->firstChild);
		}

		// --- <journal-meta> ---
		$journalMeta = $this->createElement("journal-meta");
		$this->front->appendChild($journalMeta);

		if (($meta['journalId'] ?? '') !== '') {
			$journalId = $this->createElement("journal-id", $this->cleanOjsText($meta['journalId']));
			$journalId->setAttribute("journal-id-type", "publisher-id");
			$journalMeta->appendChild($journalId);
		}

		$journaltitleGroup = $this->createElement("journal-title-group");
		$journalMeta->appendChild($journaltitleGroup);

		$journalTitleMap = is_array($meta['journalTitle'] ?? null) ? $meta['journalTitle'] : [];
		$primaryJournalTitle = $this->pickLocalizedEntry($journalTitleMap, $effectiveLocale, $submissionLocale);
		$journalTitle = $this->createElement("journal-title", $this->cleanOjsText($primaryJournalTitle['value']));
		$journalTitle->setAttribute('xml:lang', $effectiveLang);
		$journaltitleGroup->appendChild($journalTitle);

		foreach ($journalTitleMap as $locale => $name) {
			if ($locale == $effectiveLocale) {
				continue;
			}
			if (trim((string) $name) === '') {
				continue;
			}
			$journaltranstitleGroup = $this->createElement("trans-title-group");
			$journaltranstitleGroup->setAttribute("xml:lang", substr($locale, 0, 2));
			$journaltitleGroup->appendChild($journaltranstitleGroup);
			$journaltransTitle = $this->createElement('trans-title', $this->cleanOjsText($name));
			$journaltranstitleGroup->appendChild($journaltransTitle);
		}

		$journalAbbrevMap = is_array($meta['journalAbbreviation'] ?? null) ? $meta['journalAbbreviation'] : [];
		$primaryAbbrev = $this->pickLocalizedEntry($journalAbbrevMap, $effectiveLocale, $submissionLocale);
		$abbrevjournalTitle = $this->createElement("abbrev-journal-title", $this->cleanOjsText($primaryAbbrev['value']));
		$abbrevjournalTitle->setAttribute("abbrev-type", "publisher");
		$journaltitleGroup->appendChild($abbrevjournalTitle);

		if (($meta['printIssn'] ?? '') !== '') {
			$journalMeta->appendChild($this->createElement("issn", $this->cleanOjsText($meta['printIssn'])))->setAttribute("pub-type", "ppub");
		}
		if (($meta['onlineIssn'] ?? '') !== '') {
			$journalMeta->appendChild($this->createElement("issn", $this->cleanOjsText($meta['onlineIssn'])))->setAttribute("pub-type", "epub");
		}
		$journalMeta->appendChild($this->createElement("publisher"))
			->appendChild($this->createElement('publisher-name', $this->cleanOjsText($meta['publisherName'] ?? '')));

		// --- <article-meta> ---
		$articleMeta = $this->createElement("article-meta");
		$this->front->appendChild($articleMeta);

		if (($meta['doi'] ?? '') !== '' || $article) {
			$articleMeta->appendChild($this->createElement('article-id', $this->cleanOjsText($meta['doi'] ?? '')))
				->setAttribute('pub-id-type', 'doi');
		}

		$subjectMap = is_array($meta['subject'] ?? null) ? $meta['subject'] : [];
		$primarySubject = $this->pickLocalizedEntry($subjectMap, $effectiveLocale, $submissionLocale);
		if ($primarySubject['value'] !== '') {
			$articleCategories = $this->createElement('article-categories');
			$articleMeta->appendChild($articleCategories);
			$subjGroup = $this->createElement('subj-group');
			$subjGroup->appendChild($this->createElement('subject', $this->cleanOjsText($primarySubject['value'])));
			$subjGroup->setAttribute('subj-group-type', 'heading');
			$articleCategories->appendChild($subjGroup);
		}

		// --- <title-group> ---
		$titleGroup = $this->createElement("title-group");
		$articleMeta->appendChild($titleGroup);

		$titleMap = is_array($meta['title'] ?? null) ? $meta['title'] : [];
		$subtitleMap = is_array($meta['subtitle'] ?? null) ? $meta['subtitle'] : [];
		$primaryTitle = $this->pickLocalizedEntry($titleMap, $effectiveLocale, $submissionLocale);
		$primarySubtitle = isset($subtitleMap[$primaryTitle['locale']]) ? trim((string) $subtitleMap[$primaryTitle['locale']]) : '';
		if ($primarySubtitle === '' && isset($subtitleMap[$effectiveLocale])) {
			$primarySubtitle = trim((string) $subtitleMap[$effectiveLocale]);
		}

		$articleTitle = $this->createElement("article-title", $this->cleanOjsText($primaryTitle['value']));
		$titleGroup->appendChild($articleTitle);

		if ($primarySubtitle !== '') {
			$subtitle = $this->createElement("subtitle", $this->cleanOjsText($primarySubtitle));
			$titleGroup->appendChild($subtitle);
		}

		foreach ($titleMap as $locale => $titleVal) {
			if ($locale == $effectiveLocale) {
				continue;
			}
			if (trim((string) $titleVal) === '') {
				continue;
			}
			$transtitleGroup = $this->createElement("trans-title-group");
			$transtitleGroup->setAttribute("xml:lang", substr($locale, 0, 2));
			$titleGroup->appendChild($transtitleGroup);
			$transTitle = $this->createElement('trans-title', $this->cleanOjsText($titleVal));
			$transtitleGroup->appendChild($transTitle);
			$subVal = isset($subtitleMap[$locale]) ? trim((string) $subtitleMap[$locale]) : '';
			if ($subVal !== '') {
				$transSubtitle = $this->createElement('trans-subtitle', $this->cleanOjsText($subVal));
				$transtitleGroup->appendChild($transSubtitle);
			}
		}

		// --- Contributors & affiliations ---
		if (!empty($submission->getAuthors())) {
			$savedAffiliations = JatsAffiliations::parse($article ? $article->getData('jatsAffiliations') : null);
			if ($savedAffiliations === null && !empty($fallbackAffiliations)) {
				$savedAffiliations = JatsAffiliations::parse($fallbackAffiliations);
			}
			$this->appendContributorsAndAffiliations(
				$articleMeta,
				$submission->getAuthors(),
				$article ? $article->getData('primaryContactId') : null,
				$savedAffiliations,
				$effectiveLocale
			);
		}

		// --- Publication date ---
		if (($meta['datePublished'] ?? '') !== '') {
			try {
				$dpf = new DateTime($meta['datePublished']);
				$pubDate = $this->createElement('pub-date');
				$pubDate->setAttribute('publication-format', 'electronic');
				$pubDate->setAttribute('date-type', 'pub');
				$articleMeta->appendChild($pubDate);
				$pubDate->appendChild($this->createElement('day', $dpf->format("d")));
				$pubDate->appendChild($this->createElement('month', $dpf->format("m")));
				$pubDate->appendChild($this->createElement('year', $dpf->format("Y")));
			} catch (Exception $e) {
				// Fecha no válida, se omite
			}
		}

		// --- Issue collection year, volume & issue ---
		if (($meta['issueYear'] ?? '') !== '') {
			$issuePubDate = $this->createElement('pub-date');
			$issuePubDate->setAttribute('publication-format', 'electronic');
			$issuePubDate->setAttribute('date-type', 'collection');
			$articleMeta->appendChild($issuePubDate);
			$issuePubDate->appendChild($this->createElement('year', $this->cleanOjsText($meta['issueYear'])));
		}
		if (($meta['volume'] ?? '') !== '') {
			$articleMeta->appendChild($this->createElement("volume", $this->cleanOjsText($meta['volume'])));
		}
		if (($meta['issue'] ?? '') !== '') {
			$articleMeta->appendChild($this->createElement("issue", $this->cleanOjsText($meta['issue'])));
		}

		// --- Pagination / e-location ---
		$elocationId = trim((string) ($meta['elocationId'] ?? ''));
		if ($elocationId !== '') {
			$articleMeta->appendChild($this->createElement("elocation-id", $this->cleanOjsText($elocationId)));
		} else {
			$fpageVal = trim((string) ($meta['fpage'] ?? ''));
			$lpageVal = trim((string) ($meta['lpage'] ?? ''));
			if ($fpageVal !== '' || $lpageVal !== '') {
				$articleMeta->appendChild($this->createElement("fpage", $this->cleanOjsText($fpageVal)));
				$articleMeta->appendChild($this->createElement("lpage", $this->cleanOjsText($lpageVal)));
			}
		}

		// --- Editorial history ---
		$history = $this->createElement("history");
		$hasHistoryDates = false;
		if ($this->appendHistoryDate($history, "received", $meta['dateReceived'] ?? '')) {
			$hasHistoryDates = true;
		}
		if ($this->appendHistoryDate($history, "rev-recd", $meta['dateRevised'] ?? '')) {
			$hasHistoryDates = true;
		}
		if ($this->appendHistoryDate($history, "accepted", $meta['dateAccepted'] ?? '')) {
			$hasHistoryDates = true;
		}
		if ($hasHistoryDates) {
			$articleMeta->appendChild($history);
		}

		// --- Permissions / license ---
		$licenseUrl = trim((string) ($meta['licenseUrl'] ?? ''));
		if ($licenseUrl === '') {
			$licenseUrl = 'https://creativecommons.org/licenses/by/4.0/';
		}
		$licenseTextMap = is_array($meta['licenseText'] ?? null) ? $meta['licenseText'] : [];
		$primaryLicenseText = $this->pickLocalizedEntry($licenseTextMap, $effectiveLocale, $submissionLocale);
		$resolvedLicenseText = $primaryLicenseText['value'] !== ''
			? $primaryLicenseText['value']
			: JatsFrontMeta::getDefaultLicenseText($effectiveLocale);

		$permissions = $this->createElement("permissions");
		$articleMeta->appendChild($permissions);
		$license = $this->createElement("license");
		$license->setAttribute("license-type", "open-access");
		$license->setAttribute("xlink:href", $licenseUrl);
		$license->setAttribute("xml:lang", $effectiveLang);
		$permissions->appendChild($license);
		$license->appendChild($this->createElement("license-p", $this->cleanOjsText($resolvedLicenseText)));

		// --- Issue cover ---
		$issueCoverUrl = trim((string) ($meta['issueCoverUrl'] ?? ''));
		if ($issueCoverUrl !== '') {
			$selfUri = $this->createElement("self-uri");
			$selfUri->setAttribute("xlink:href", $issueCoverUrl);
			$selfUri->setAttribute("content-type", "image");
			$selfUri->setAttribute("specific-use", "issue-cover");
			$articleMeta->appendChild($selfUri);
		}

		// --- Abstracts ---
		$abstractMap = is_array($meta['abstract'] ?? null) ? $meta['abstract'] : [];
		$primaryAbstract = $this->pickLocalizedEntry($abstractMap, $effectiveLocale, $submissionLocale);
		$abstract = $this->createElement("abstract");
		$articleMeta->appendChild($abstract);
		$this->appendAbstractParagraphs($abstract, $primaryAbstract['value']);

		foreach ($abstractMap as $locale => $abstractText) {
			if ($locale == $effectiveLocale) {
				continue;
			}
			if (trim((string) $abstractText) === '') {
				continue;
			}
			$transAbstract = $this->createElement("trans-abstract");
			$transAbstract->setAttribute("xml:lang", substr($locale, 0, 2));
			$this->appendAbstractParagraphs($transAbstract, $abstractText);
			$articleMeta->appendChild($transAbstract);
		}

		// --- Keywords ---
		$keywordsMap = is_array($meta['keywords'] ?? null) ? $meta['keywords'] : [];
		foreach ($keywordsMap as $locale => $keywords) {
			if (empty($keywords) || !is_array($keywords)) {
				continue;
			}
			$keywordGroup = $this->createElement('kwd-group');
			$keywordGroup->setAttribute("xml:lang", substr($locale, 0, 2));
			$keywordGroup->setAttribute("kwd-group-type", 'author-keywords');
			$articleMeta->appendChild($keywordGroup);
			foreach ($keywords as $keywordStr) {
				$cleanKw = trim((string) $keywordStr);
				if ($cleanKw === '') {
					continue;
				}
				$keywordGroup->appendChild($this->createElement('kwd', $this->cleanOjsText($cleanKw)));
			}
		}

		// --- Page count ---
		$pageCountNum = intval($meta['pageCount'] ?? 0);
		if ($pageCountNum <= 0) {
			$startPageNum = intval($meta['fpage'] ?? 0);
			$endPageNum = intval($meta['lpage'] ?? 0);
			if ($endPageNum > 0) {
				if ($startPageNum > 1 && $endPageNum > $startPageNum) {
					$pageCountNum = ($endPageNum - $startPageNum) + 1;
				} else {
					$pageCountNum = $endPageNum;
				}
			} else {
				$pageCountNum = $startPageNum;
			}
		}
		if ($pageCountNum > 0) {
			$counts = $this->createElement("counts");
			$articleMeta->appendChild($counts);
			$pageCount = $this->createElement("page-count");
			$pageCount->setAttribute("count", $pageCountNum);
			$counts->appendChild($pageCount);
		}
	}

	/**
	 * Construye y añade <contrib-group>, los nodos <aff> deduplicados (con granularidad SciELO SPS 1.9)
	 * y <author-notes>/<corresp> al elemento <article-meta>.
	 *
	 * @param DOMElement $articleMeta
	 * @param array $authors Lista de objetos Author de OJS o arrays equivalentes
	 * @param int|string|null $primaryContactId
	 * @param array|null $savedAffiliations Estructura normalizada jatsAffiliations (o null para autodetectar)
	 * @param string $locale Idioma principal del envío
	 */
	public function appendContributorsAndAffiliations(
		DOMElement $articleMeta,
		array $authors,
		$primaryContactId = null,
		$savedAffiliations = null,
		$locale = 'en'
	) {
		if (empty($authors)) {
			return;
		}

		$affData = JatsAffiliations::resolveForAuthors($savedAffiliations, $authors, $primaryContactId);
		$catalog = isset($affData['affiliations']) && is_array($affData['affiliations']) ? $affData['affiliations'] : [];
		$authorMap = isset($affData['authorMap']) && is_array($affData['authorMap']) ? $affData['authorMap'] : [];
		$correspIds = isset($affData['correspondingAuthorIds']) && is_array($affData['correspondingAuthorIds'])
			? array_map('strval', $affData['correspondingAuthorIds'])
			: [];
		$correspNotes = isset($affData['correspNotes']) && is_array($affData['correspNotes'])
			? $affData['correspNotes']
			: [];

		// Determinar qué filiaciones del catálogo están referenciadas por al menos un autor
		// para evitar nodos <aff> huérfanos y garantizar numeración secuencial 1..N en el XML.
		$referencedIds = [];
		foreach ($authors as $idx => $author) {
			$info = JatsAffiliations::extractAuthorInfo($author, $idx);
			$aid = $info['id'];
			if (!empty($authorMap[$aid]) && is_array($authorMap[$aid])) {
				foreach ($authorMap[$aid] as $rid) {
					$referencedIds[(string) $rid] = true;
				}
			}
		}

		$activeAffs = [];
		$idToOutput = []; // catalogId => ['id' => 'aff-N', 'label' => 'N', 'aff' => array]
		$outIndex = 1;
		$hasAnyReference = !empty($referencedIds);

		foreach ($catalog as $affItem) {
			$origId = (string) ($affItem['id'] ?? '');
			if ($origId === '') {
				continue;
			}
			if ($hasAnyReference && !isset($referencedIds[$origId])) {
				continue;
			}
			$outId = 'aff-' . $outIndex;
			$outLabel = (string) $outIndex;
			$outIndex++;
			$entry = [
				'id' => $outId,
				'label' => $outLabel,
				'aff' => $affItem,
			];
			$activeAffs[] = $entry;
			$idToOutput[$origId] = $entry;
		}

		$contribGroup = $this->createElement('contrib-group');
		$contribGroup->setAttribute('content-type', 'author');
		$articleMeta->appendChild($contribGroup);

		$correspEntries = [];

		foreach ($authors as $idx => $author) {
			$info = JatsAffiliations::extractAuthorInfo($author, $idx);
			$aid = $info['id'];

			$contrib = $this->createElement('contrib');
			$contrib->setAttribute('contrib-type', 'author');

			$isCorresp = in_array($aid, $correspIds, true);
			$correspId = null;
			if ($isCorresp) {
				$contrib->setAttribute('corresp', 'yes');
				$correspId = 'c' . (count($correspEntries) + 1);
				$correspEntries[] = [
					'id' => $correspId,
					'info' => $info,
					'note' => isset($correspNotes[$aid]) ? trim((string) $correspNotes[$aid]) : '',
				];
			}

			$contribGroup->appendChild($contrib);

			if ($info['orcid'] !== '') {
				$orcid = $this->createElement('contrib-id', $this->cleanOjsText($info['orcid']));
				$orcid->setAttribute('contrib-id-type', 'orcid');
				$contrib->appendChild($orcid);
			}

			$name = $this->createElement('name');
			$contrib->appendChild($name);

			if ($info['familyName'] !== '') {
				$surname = $this->createElement('surname', $this->cleanOjsText($info['familyName']));
				$name->appendChild($surname);
			}

			$givenNames = $this->createElement('given-names', $this->cleanOjsText($info['givenName']));
			$name->appendChild($givenNames);

			if ($info['email'] !== '') {
				$email = $this->createElement('email', $this->cleanOjsText($info['email']));
				$contrib->appendChild($email);
			}

			$assignedIds = isset($authorMap[$aid]) && is_array($authorMap[$aid]) ? $authorMap[$aid] : [];
			foreach ($assignedIds as $assignedId) {
				$key = (string) $assignedId;
				if (!isset($idToOutput[$key])) {
					continue;
				}
				$xref = $this->createElement('xref', $idToOutput[$key]['label']);
				$xref->setAttribute('ref-type', 'aff');
				$xref->setAttribute('rid', $idToOutput[$key]['id']);
				$contrib->appendChild($xref);
			}

			if ($isCorresp && $correspId !== null) {
				$correspXref = $this->createElement('xref', '*');
				$correspXref->setAttribute('ref-type', 'corresp');
				$correspXref->setAttribute('rid', $correspId);
				$contrib->appendChild($correspXref);
			}
		}

		// Emitir nodos <aff> deduplicados directamente bajo <article-meta>
		$isScielo = ($this->specificUse === 'scielo');
		foreach ($activeAffs as $entry) {
			$affItem = $entry['aff'];
			$affEl = $this->createElement('aff');
			$affEl->setAttribute('id', $entry['id']);
			$articleMeta->appendChild($affEl);

			$affEl->appendChild($this->createElement('label', $entry['label']));

			if (($affItem['original'] ?? '') !== '') {
				$instOriginal = $this->createElement('institution', $this->cleanOjsText($affItem['original']));
				$instOriginal->setAttribute('content-type', 'original');
				$affEl->appendChild($instOriginal);
			}

			if ($isScielo) {
				if (($affItem['orgname'] ?? '') !== '') {
					$instOrgname = $this->createElement('institution', $this->cleanOjsText($affItem['orgname']));
					$instOrgname->setAttribute('content-type', 'orgname');
					$affEl->appendChild($instOrgname);
				}

				if (($affItem['orgdiv1'] ?? '') !== '') {
					$instOrgdiv1 = $this->createElement('institution', $this->cleanOjsText($affItem['orgdiv1']));
					$instOrgdiv1->setAttribute('content-type', 'orgdiv1');
					$affEl->appendChild($instOrgdiv1);
				}

				if (($affItem['orgdiv2'] ?? '') !== '') {
					$instOrgdiv2 = $this->createElement('institution', $this->cleanOjsText($affItem['orgdiv2']));
					$instOrgdiv2->setAttribute('content-type', 'orgdiv2');
					$affEl->appendChild($instOrgdiv2);
				}

				$city = $affItem['city'] ?? '';
				$state = $affItem['state'] ?? '';
				if ($city !== '' || $state !== '') {
					$addrLine = $this->createElement('addr-line');
					$affEl->appendChild($addrLine);
					if ($city !== '') {
						$cityEl = $this->createElement('named-content', $this->cleanOjsText($city));
						$cityEl->setAttribute('content-type', 'city');
						$addrLine->appendChild($cityEl);
					}
					if ($state !== '') {
						$stateEl = $this->createElement('named-content', $this->cleanOjsText($state));
						$stateEl->setAttribute('content-type', 'state');
						$addrLine->appendChild($stateEl);
					}
				}
			}

			$countryCode = $affItem['countryCode'] ?? '';
			$countryName = $affItem['countryName'] ?? '';
			if ($countryCode !== '' || $countryName !== '') {
				$countryDisplay = $countryName !== '' ? $countryName : $countryCode;
				$countryEl = $this->createElement('country', $this->cleanOjsText($countryDisplay));
				if ($countryCode !== '') {
					$countryEl->setAttribute('country', $countryCode);
				}
				$affEl->appendChild($countryEl);
			}
		}

		// Emitir <author-notes>/<corresp> para todos los autores de correspondencia
		if (!empty($correspEntries)) {
			$authorNotes = $this->createElement('author-notes');
			$articleMeta->appendChild($authorNotes);

			foreach ($correspEntries as $correspEntry) {
				$correspEl = $this->createElement('corresp');
				$correspEl->setAttribute('id', $correspEntry['id']);
				$authorNotes->appendChild($correspEl);

				$correspEl->appendChild($this->createElement('label', '*'));

				$fullName = trim($correspEntry['info']['givenName'] . ' ' . $correspEntry['info']['familyName']);
				$note = $correspEntry['note'];
				$email = $correspEntry['info']['email'];

				$prefixParts = [];
				if ($fullName !== '') {
					$prefixParts[] = $fullName;
				}
				if ($note !== '') {
					$prefixParts[] = rtrim($note, '.');
				}
				$prefixText = implode('. ', $prefixParts);

				if ($prefixText !== '') {
					$correspEl->appendChild($this->createTextNode(' ' . $prefixText . '.'));
				}
				if ($email !== '') {
					$correspEl->appendChild($this->createTextNode(' E-mail: '));
					$correspEl->appendChild($this->createElement('email', $this->cleanOjsText($email)));
				}
			}
		}
	}

	/**
	 * Añade un nodo <date> dentro de <history> con formato JATS (iso-8601-date + day/month/year).
	 *
	 * @param DOMElement $history
	 * @param string $dateType Tipo JATS (received, rev-recd, accepted)
	 * @param string|null $dateValue Fecha en formato compatible con DateTime
	 * @return bool True si se añadió el nodo
	 */
	private function appendHistoryDate(DOMElement $history, $dateType, $dateValue)
	{
		if (empty($dateValue)) {
			return false;
		}

		try {
			$dt = new DateTime($dateValue);
		} catch (Exception $e) {
			if (class_exists('JatsWizardPlugin')) {
				JatsWizardPlugin::log('WARNING', 'Invalid history date value', [
					'dateType' => $dateType,
					'dateValue' => $dateValue,
					'error' => $e->getMessage(),
				]);
			}
			return false;
		}

		$dateElement = $this->createElement("date");
		$dateElement->setAttribute("date-type", $dateType);
		$dateElement->setAttribute("iso-8601-date", $dt->format("Y-m-d"));
		$history->appendChild($dateElement);

		$dateElement->appendChild($this->createElement("day", $dt->format("d")));
		$dateElement->appendChild($this->createElement("month", $dt->format("m")));
		$dateElement->appendChild($this->createElement("year", $dt->format("Y")));

		return true;
	}

	/**
	 * Recupera la fecha más reciente de aceptación editorial del envío desde EditDecisionDAO.
	 * En OJS 3.3 EditDecisionDAO registra la constante numérica SUBMISSION_EDITOR_DECISION_ACCEPT
	 * con el mismo timestamp que el Activity Log, pero sin depender del idioma de la interfaz.
	 *
	 * @param Submission $submission
	 * @return string|null
	 */
	private function getAcceptanceDate(Submission $submission)
	{
		try {
			import('classes.workflow.EditorDecisionActionsManager');
			$editDecisionDao = DAORegistry::getDAO('EditDecisionDAO');
			if (!$editDecisionDao || !defined('SUBMISSION_EDITOR_DECISION_ACCEPT')) {
				return null;
			}

			$decisions = $editDecisionDao->getEditorDecisions($submission->getId());
			if (empty($decisions) || !is_array($decisions)) {
				return null;
			}

			$latestDate = null;
			$latestTs = null;
			foreach ($decisions as $decision) {
				if (
					!isset($decision['decision']) ||
					(int) $decision['decision'] !== (int) SUBMISSION_EDITOR_DECISION_ACCEPT ||
					empty($decision['dateDecided'])
				) {
					continue;
				}
				$ts = strtotime($decision['dateDecided']);
				if ($ts === false) {
					continue;
				}
				if ($latestTs === null || $ts > $latestTs) {
					$latestTs = $ts;
					$latestDate = $decision['dateDecided'];
				}
			}

			return $latestDate;
		} catch (Throwable $e) {
			if (class_exists('JatsWizardPlugin')) {
				JatsWizardPlugin::log('WARNING', 'Failed to retrieve acceptance date', [
					'submissionId' => $submission->getId(),
					'error' => $e->getMessage(),
				]);
			}
			return null;
		}
	}

	/**
	 * Recupera la fecha más reciente de subida de versión revisada en fase de revisión
	 * (antes o en la fecha de aceptación, si existe).
	 * Consulta principalmente el Activity Log (SubmissionEventLogDAO) y usa SubmissionFileService
	 * como respaldo si no hay entradas con fileStage en el log.
	 *
	 * @param Submission $submission
	 * @param string|null $dateAccepted
	 * @return string|null
	 */
	private function getRevisionDate(Submission $submission, $dateAccepted = null)
	{
		try {
			import('classes.log.SubmissionEventLogEntry');
			import('lib.pkp.classes.log.SubmissionFileEventLogEntry');
			import('lib.pkp.classes.submission.SubmissionFile');

			$acceptedTs = null;
			if (!empty($dateAccepted)) {
				$parsedAccepted = strtotime($dateAccepted);
				if ($parsedAccepted !== false) {
					$acceptedTs = $parsedAccepted;
				}
			}

			$revisionFileStages = [];
			if (defined('SUBMISSION_FILE_REVIEW_REVISION')) {
				$revisionFileStages[] = (int) SUBMISSION_FILE_REVIEW_REVISION;
			}
			if (defined('SUBMISSION_FILE_INTERNAL_REVIEW_REVISION')) {
				$revisionFileStages[] = (int) SUBMISSION_FILE_INTERNAL_REVIEW_REVISION;
			}

			$fileUploadEventTypes = [];
			if (defined('SUBMISSION_LOG_FILE_REVISION_UPLOAD')) {
				$fileUploadEventTypes[] = (int) SUBMISSION_LOG_FILE_REVISION_UPLOAD;
			}
			if (defined('SUBMISSION_LOG_FILE_UPLOAD')) {
				$fileUploadEventTypes[] = (int) SUBMISSION_LOG_FILE_UPLOAD;
			}

			$latestDate = null;
			$latestTs = null;

			$submissionEventLogDao = DAORegistry::getDAO('SubmissionEventLogDAO');
			if ($submissionEventLogDao) {
				$eventLogEntries = $submissionEventLogDao->getBySubmissionId($submission->getId());
				if ($eventLogEntries) {
					while ($entry = $eventLogEntries->next()) {
						$dateLogged = $entry->getDateLogged();
						if (empty($dateLogged)) {
							continue;
						}
						$ts = strtotime($dateLogged);
						if ($ts === false) {
							continue;
						}
						if ($acceptedTs !== null && $ts > $acceptedTs) {
							continue;
						}

						$eventType = (int) $entry->getEventType();
						$params = $entry->getParams();

						$isReviewRevisionUpload =
							in_array($eventType, $fileUploadEventTypes, true) &&
							is_array($params) &&
							isset($params['fileStage']) &&
							in_array((int) $params['fileStage'], $revisionFileStages, true);

						$isLegacyAuthorRevision =
							defined('SUBMISSION_LOG_AUTHOR_REVISION') &&
							$eventType === (int) SUBMISSION_LOG_AUTHOR_REVISION;

						if ($isReviewRevisionUpload || $isLegacyAuthorRevision) {
							if ($latestTs === null || $ts > $latestTs) {
								$latestTs = $ts;
								$latestDate = $dateLogged;
							}
						}
					}
				}
			}

			if ($latestDate !== null) {
				return $latestDate;
			}

			// Fallback: ficheros actuales en fase de revisión por si el log histórico no guarda fileStage
			if (!empty($revisionFileStages) && class_exists('Services')) {
				$submissionFileService = Services::get('submissionFile');
				if ($submissionFileService) {
					$revisionFiles = $submissionFileService->getMany([
						'submissionIds' => [$submission->getId()],
						'fileStages' => $revisionFileStages,
					]);
					foreach ($revisionFiles as $file) {
						$candidateDates = array_filter([
							$file->getData('updatedAt'),
							$file->getData('createdAt'),
						]);
						foreach ($candidateDates as $fileDate) {
							$ts = strtotime($fileDate);
							if ($ts === false) {
								continue;
							}
							if ($acceptedTs !== null && $ts > $acceptedTs) {
								continue;
							}
							if ($latestTs === null || $ts > $latestTs) {
								$latestTs = $ts;
								$latestDate = $fileDate;
							}
						}
					}
				}
			}

			return $latestDate;
		} catch (Throwable $e) {
			if (class_exists('JatsWizardPlugin')) {
				JatsWizardPlugin::log('WARNING', 'Failed to retrieve revision date', [
					'submissionId' => $submission->getId(),
					'error' => $e->getMessage(),
				]);
			}
			return null;
		}
	}

	public function removeSections($sectionIds)
	{
		if (empty($sectionIds)) {
			return;
		}
		$xpath = new DOMXPath($this);
		foreach ($sectionIds as $id) {
			$nodes = $xpath->query("//sec[@id='" . $id . "']");
			foreach ($nodes as $node) {
				if ($node->parentNode) {
					$node->parentNode->removeChild($node);
				}
			}
		}
	}

	public function renameSections($renamedSecs, $scieloMode = false)
	{
		if (empty($renamedSecs)) {
			return;
		}
		$xpath = new DOMXPath($this);
		foreach ($renamedSecs as $id => $newTitle) {
			$newTitle = trim((string) $newTitle);
			if ($newTitle === '') {
				continue;
			}
			$safeId = str_replace("'", "", (string) $id);
			$secTitles = $xpath->query("//sec[@id='" . $safeId . "']/title");
			if ($secTitles && $secTitles->length > 0) {
				foreach ($secTitles as $node) {
					$node->nodeValue = htmlspecialchars($newTitle, ENT_XML1, 'UTF-8');
				}
				continue;
			}
			$appNodes = $xpath->query("//app[@id='" . $safeId . "']");
			if ($appNodes && $appNodes->length > 0) {
				foreach ($appNodes as $appEl) {
					$this->setAppendixHeading($appEl, $newTitle, (bool) $scieloMode);
				}
			}
		}
	}

	/**
	 * Fallback helper to move body sections to <back><app-group><app> when IDs were
	 * re-matched by title after uploading a revised DOCX.
	 *
	 * @param array $sectionIds
	 * @param bool $scieloMode
	 */
	public function moveSectionsToAppendices($sectionIds, $scieloMode = false)
	{
		$targetIds = array_values(array_unique(array_filter(array_map('trim', (array) $sectionIds), function ($id) {
			return $id !== '';
		})));
		if (empty($targetIds)) {
			return;
		}
		$targetSet = array_flip($targetIds);
		$xpath = new DOMXPath($this);
		$articleEl = $xpath->query('//article')->item(0);
		if (!$articleEl) {
			return;
		}

		$sectionsToMove = [];
		$bodySecs = $xpath->query('./body/sec[@id]', $articleEl);
		if ($bodySecs) {
			foreach ($bodySecs as $sec) {
				if (isset($targetSet[$sec->getAttribute('id')])) {
					$sectionsToMove[] = $sec;
				}
			}
		}
		if (empty($sectionsToMove)) {
			return;
		}

		$backEl = $xpath->query('./back', $articleEl)->item(0);
		if (!$backEl) {
			$backEl = $this->createElement('back');
			$articleEl->appendChild($backEl);
		}
		$appGroupEl = $xpath->query('./app-group', $backEl)->item(0);
		if (!$appGroupEl) {
			$appGroupEl = $this->createElement('app-group');
			$backEl->appendChild($appGroupEl);
		}

		$existingIds = [];
		foreach ($xpath->query('//*[@id]') as $n) {
			$existingIds[$n->getAttribute('id')] = true;
		}
		$nextNum = 1;
		$idMap = [];

		foreach ($sectionsToMove as $sec) {
			$oldId = $sec->getAttribute('id');
			while (isset($existingIds['app' . $nextNum])) {
				$nextNum++;
			}
			$appId = 'app' . $nextNum;
			$existingIds[$appId] = true;
			$nextNum++;

			$appEl = $this->createElement('app');
			$appEl->setAttribute('id', $appId);

			$titleNode = $xpath->query('./title', $sec)->item(0);
			if ($titleNode) {
				$this->setAppendixHeading($appEl, trim($titleNode->textContent), (bool) $scieloMode);
			}

			$children = [];
			foreach ($sec->childNodes as $child) {
				if ($child !== $titleNode) {
					$children[] = $child;
				}
			}
			foreach ($children as $child) {
				$appEl->appendChild($child);
			}

			$appGroupEl->appendChild($appEl);
			if ($sec->parentNode) {
				$sec->parentNode->removeChild($sec);
			}
			$idMap[$oldId] = $appId;
		}

		foreach ($idMap as $oldId => $appId) {
			$safeOld = str_replace("'", "", $oldId);
			foreach ($xpath->query("//xref[@rid='" . $safeOld . "']") as $xref) {
				$xref->setAttribute('rid', $appId);
				$xref->setAttribute('ref-type', 'app');
			}
		}
	}

	/**
	 * Sets JATS / SciELO compliant <label> and/or <title> at the start of an <app> element.
	 */
	private function setAppendixHeading($appEl, $rawTitle, $scieloMode = false)
	{
		$xpath = new DOMXPath($this);
		foreach ($xpath->query('./label | ./title', $appEl) as $old) {
			if ($old->parentNode) {
				$old->parentNode->removeChild($old);
			}
		}

		$firstChild = $appEl->firstChild;
		$insertBeforeFirst = function ($node) use ($appEl, &$firstChild) {
			if ($firstChild) {
				$appEl->insertBefore($node, $firstChild);
			} else {
				$appEl->appendChild($node);
			}
		};

		$rawTitle = trim((string) $rawTitle);
		if ($rawTitle === '') {
			return;
		}

		if (preg_match('/^(?i:ap[eéê]ndice|appendix|annexe|anexo)(?:\s+(?:[A-Z](?:\.\d+)*|\d+(?:\.\d+)*|[IVXLCDM]+))?(?=$|[\s.:–—-])/u', $rawTitle, $m)) {
			$labelText = trim($m[0]);
			$rest = trim(ltrim(trim(substr($rawTitle, strlen($m[0]))), " \t.:–—-"));

			$labelEl = $this->createElement('label');
			$labelEl->appendChild($this->createTextNode($labelText));
			$insertBeforeFirst($labelEl);

			if ($rest !== '') {
				$titleEl = $this->createElement('title');
				$titleEl->appendChild($this->createTextNode($rest));
				$insertBeforeFirst($titleEl);
			}
		} elseif ($scieloMode) {
			$labelEl = $this->createElement('label');
			$labelEl->appendChild($this->createTextNode($rawTitle));
			$insertBeforeFirst($labelEl);
		} else {
			$titleEl = $this->createElement('title');
			$titleEl->appendChild($this->createTextNode($rawTitle));
			$insertBeforeFirst($titleEl);
		}
	}

	public function removeFiguresTables($ids)
	{
		if (empty($ids)) {
			return;
		}
		$xpath = new DOMXPath($this);
		foreach ($ids as $id) {
			$nodes = $xpath->query("//*[@id='" . $id . "']");
			foreach ($nodes as $node) {
				if ($node->parentNode) {
					$node->parentNode->removeChild($node);
				}
			}
		}
	}

	public function renameFiguresTables($renamedItems)
	{
		if (empty($renamedItems)) {
			return;
		}
		$xpath = new DOMXPath($this);
		foreach ($renamedItems as $id => $newTitle) {
			if (trim((string) $newTitle) === '') {
				continue;
			}
			$safeTitle = htmlspecialchars($newTitle, ENT_XML1, 'UTF-8');
			$nodes = $xpath->query("//*[@id='" . $id . "']");
			foreach ($nodes as $node) {
				// Standard JATS structure: ./caption/title
				$captionTitleNodes = $xpath->query("./caption/title", $node);
				if ($captionTitleNodes->length > 0) {
					foreach ($captionTitleNodes as $titleNode) {
						$titleNode->nodeValue = $safeTitle;
					}
					continue;
				}

				// Legacy fallback: direct ./title
				$directTitleNodes = $xpath->query("./title", $node);
				if ($directTitleNodes->length > 0) {
					foreach ($directTitleNodes as $titleNode) {
						$titleNode->nodeValue = $safeTitle;
					}
					continue;
				}

				// Create <caption><title> inside <fig>, <table-wrap>, or <table-wrap-group>
				$captionNode = $xpath->query("./caption", $node)->item(0);
				if (!$captionNode) {
					$captionNode = $this->createElement("caption");
					$labelNodes = $xpath->query("./label", $node);
					if ($labelNodes->length > 0) {
						$node->insertBefore($captionNode, $labelNodes->item(0)->nextSibling);
					} else {
						$node->insertBefore($captionNode, $node->firstChild);
					}
				}
				$titleElement = $this->createElement("title", $safeTitle);
				if ($captionNode->firstChild) {
					$captionNode->insertBefore($titleElement, $captionNode->firstChild);
				} else {
					$captionNode->appendChild($titleElement);
				}
			}
		}
	}

		/**
		 * Updates detected note text on <fig> (caption/p), <table-wrap> (table-wrap-foot/p),
		 * or <table-wrap-group> (last child table-wrap's table-wrap-foot/p).
		 */
		public function updateFiguresTablesNotes($editedNotes)
		{
			if (empty($editedNotes)) {
				return;
			}
			$xpath = new DOMXPath($this);
			foreach ($editedNotes as $id => $newNote) {
				$trimmed = trim((string) $newNote);
				if ($trimmed === '') {
					continue;
				}
				$safeNote = htmlspecialchars($trimmed, ENT_XML1, 'UTF-8');
				$nodes = $xpath->query("//*[@id='" . $id . "']");
				foreach ($nodes as $node) {
					$tag = strtolower($node->nodeName);
					if ($tag === 'fig') {
						$captionEl = $xpath->query("./caption", $node)->item(0);
						if (!$captionEl) {
							$captionEl = $this->createElement("caption");
							$labelEl = $xpath->query("./label", $node)->item(0);
							if ($labelEl) {
								$node->insertBefore($captionEl, $labelEl->nextSibling);
							} else {
								$node->insertBefore($captionEl, $node->firstChild);
							}
						}
						$notePs = $xpath->query("./p", $captionEl);
						if ($notePs->length > 0) {
							$notePs->item(0)->nodeValue = $safeNote;
							for ($i = $notePs->length - 1; $i >= 1; $i--) {
								$captionEl->removeChild($notePs->item($i));
							}
						} else {
							$captionEl->appendChild($this->createElement("p", $safeNote));
						}
					} elseif ($tag === 'table-wrap' || $tag === 'table-wrap-group') {
						$target = $node;
						if ($tag === 'table-wrap-group') {
							$lastChild = $xpath->query("./table-wrap[last()]", $node)->item(0);
							if ($lastChild) {
								$target = $lastChild;
							}
						}
						$footEl = $xpath->query("./table-wrap-foot", $target)->item(0);
						if (!$footEl) {
							$footEl = $this->createElement("table-wrap-foot");
							$firstAttrib = $xpath->query("./attrib", $target)->item(0);
							if ($firstAttrib) {
								$target->insertBefore($footEl, $firstAttrib);
							} else {
								$target->appendChild($footEl);
							}
						}
						$notePs = $xpath->query("./p", $footEl);
						if ($notePs->length > 0) {
							$notePs->item(0)->nodeValue = $safeNote;
							for ($i = $notePs->length - 1; $i >= 1; $i--) {
								$footEl->removeChild($notePs->item($i));
							}
						} else {
							$footEl->appendChild($this->createElement("p", $safeNote));
						}
					}
				}
			}
		}

		/**
		 * Updates detected source attribution (<attrib>) on <fig>, <table-wrap>,
		 * or <table-wrap-group> (last child table-wrap's <attrib>).
		 */
		public function updateFiguresTablesAttribs($editedAttribs)
		{
			if (empty($editedAttribs)) {
				return;
			}
			$xpath = new DOMXPath($this);
			foreach ($editedAttribs as $id => $newAttrib) {
				$trimmed = trim((string) $newAttrib);
				if ($trimmed === '') {
					continue;
				}
				$safeAttrib = htmlspecialchars($trimmed, ENT_XML1, 'UTF-8');
				$nodes = $xpath->query("//*[@id='" . $id . "']");
				foreach ($nodes as $node) {
					$target = $node;
					if (strtolower($node->nodeName) === 'table-wrap-group') {
						$lastChild = $xpath->query("./table-wrap[last()]", $node)->item(0);
						if ($lastChild) {
							$target = $lastChild;
						}
					}
					$attribs = $xpath->query("./attrib", $target);
					if ($attribs->length > 0) {
						$attribs->item(0)->nodeValue = $safeAttrib;
						for ($i = $attribs->length - 1; $i >= 1; $i--) {
							$target->removeChild($attribs->item($i));
						}
					} else {
						$target->appendChild($this->createElement("attrib", $safeAttrib));
					}
				}
			}
		}
}
