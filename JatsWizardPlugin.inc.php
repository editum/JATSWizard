<?php

/**
 * @file plugins/generic/jatsWizard/JatsWizardPlugin.inc.php
 *
 * Copyright (c) 2014-2019 Simon Fraser University Library
 * Copyright (c) 2003-2019 John Willinsky
 * Distributed under the GNU GPL v2.
 *
 * @brief main class of the DOCX to JATS XML Converter Plugin
 */

import('lib.pkp.classes.plugins.GenericPlugin');

class JatsWizardPlugin extends GenericPlugin
{
	/**
	 * @copydoc Plugin::getDisplayName()
	 */
	function getDisplayName()
	{
		return __('plugins.generic.jatsWizard.displayName');
	}

	/**
	 * @copydoc Plugin::getDescription()
	 */
	function getDescription()
	{
		return __('plugins.generic.jatsWizard.description');
	}
	public function getActions($request, $verb)
	{

		$actions = parent::getActions($request, $verb);

		if (!$this->getEnabled()) {
			return $actions;
		}

		$router = $request->getRouter();

		$actions[] = new LinkAction(
			'settings',
			new AjaxModal($router->url($request, null, null, 'manage', null, array('verb' => 'settings', 'plugin' => $this->getName(), 'category' => 'generic')), $this->getDisplayName()),
			__('manager.plugins.settings'),
			null
		);

		return $actions;
	}
	public function manage($args, $request)
	{
		switch ($request->getUserVar('verb')) {
			case 'settings':
				return $this->settings($args, $request);
			case 'saveSettings':

				return $this->saveSettings($args, $request);
		}
		return parent::manage($args, $request);
	}
	public function settings($args, $request, $errorMessage = null)
	{
		$templateMgr = TemplateManager::getManager($request);

		$context = $request->getContext();
		$contextId = $context ? $context->getId() : CONTEXT_ID_NONE;

		$pipelineUrl = $this->getSetting($contextId, 'pipelineUrl');
		if ($pipelineUrl === null) {
			$pipelineUrl = 'http://fiber22.um.es:8000';
		}
		$enableXmlGalleyViewer = (bool) $this->getSetting($contextId, 'enableXmlGalleyViewer');
		$conflictingXmlViewers = $this->_getActiveConflictingXmlViewerPlugins($contextId);

		$templateMgr->assign([
			'pipelineUrl' => $pipelineUrl,
			'enableXmlGalleyViewer' => $enableXmlGalleyViewer,
			'conflictingXmlViewers' => $conflictingXmlViewers,
			'settingsError' => $errorMessage,
			'pluginName' => $this->getName(),
		]);

		return new JSONMessage(
			true,
			$templateMgr->fetch(
				$this->getTemplateResource('settings.tpl')
			)
		);
	}
	public function saveSettings($args, $request)
	{
		$context = $request->getContext();
		$contextId = $context ? $context->getId() : CONTEXT_ID_NONE;

		$pipelineUrl = trim((string) $request->getUserVar('pipelineUrl'));
		$enableXmlGalleyViewer = !empty($request->getUserVar('enableXmlGalleyViewer'));

		if ($enableXmlGalleyViewer) {
			$conflicts = $this->_getActiveConflictingXmlViewerPlugins($contextId);
			if (!empty($conflicts)) {
				$names = array_map(function ($item) {
					return $item['displayName'];
				}, $conflicts);
				$errorMsg = __('plugins.generic.jatsWizard.settings.xmlViewerConflictError', [
					'plugins' => implode(', ', $names),
				]);
				return $this->settings($args, $request, $errorMsg);
			}
		}

		$this->updateSetting(
			$contextId,
			'pipelineUrl',
			$pipelineUrl,
			'string'
		);
		$this->updateSetting(
			$contextId,
			'enableXmlGalleyViewer',
			$enableXmlGalleyViewer,
			'bool'
		);

		return new JSONMessage(true);
	}

	/**
	 * Detect active XML galley viewer plugins installed in the current journal
	 * (e.g. lensGalley, lensGalleyBits, jatsParser, xmlGalley) that would conflict
	 * with JATSWizard acting as the frontend XML galley viewer.
	 *
	 * @param int $contextId
	 * @return array<int, array{name: string, displayName: string}>
	 */
	protected function _getActiveConflictingXmlViewerPlugins($contextId)
	{
		$knownNames = [
			'lensgalleyplugin',
			'lensgalley',
			'lensgalleybitsplugin',
			'lensgalleybits',
			'jatsparserplugin',
			'jatsparser',
			'xmlgalleyplugin',
			'xmlgalley',
			'jatsgalleyplugin',
			'jatsgalley',
			'nlmxmlgalleyplugin',
		];
		$nonXmlViewers = [
			strtolower((string) $this->getName()),
			'pdfjsviewerplugin',
			'htmlarticlegalleyplugin',
		];

		$conflicts = [];
		$seen = [];

		try {
			$genericPlugins = PluginRegistry::loadCategory('generic', false, $contextId);
			if (is_array($genericPlugins)) {
				foreach ($genericPlugins as $plugin) {
					if (!is_object($plugin) || !method_exists($plugin, 'getName')) {
						continue;
					}
					$nameLower = strtolower((string) $plugin->getName());
					$classLower = strtolower(get_class($plugin));
					if (in_array($nameLower, $nonXmlViewers, true)) {
						continue;
					}
					$isEnabled = method_exists($plugin, 'getEnabled') && $plugin->getEnabled($contextId);
					if (!$isEnabled) {
						continue;
					}
					$isKnownXmlViewer = in_array($nameLower, $knownNames, true)
						|| in_array($classLower, $knownNames, true)
						|| preg_match('/lens.*galley|xml.*galley|jats.*parser|jats.*galley/i', $nameLower)
						|| preg_match('/lens.*galley|xml.*galley|jats.*parser|jats.*galley/i', $classLower);
					if ($isKnownXmlViewer && !isset($seen[$nameLower])) {
						$seen[$nameLower] = true;
						$displayName = method_exists($plugin, 'getDisplayName')
							? (string) $plugin->getDisplayName()
							: (string) $plugin->getName();
						$conflicts[] = [
							'name' => (string) $plugin->getName(),
							'displayName' => $displayName,
						];
					}
				}
			}
		} catch (Throwable $e) {
			self::log('WARNING', 'Failed inspecting installed generic plugins for XML viewer conflicts', [
				'error' => $e->getMessage(),
			]);
		}

		// Also inspect hooks already registered on ArticleHandler::view::galley as fallback
		try {
			$galleyHooks = HookRegistry::getHooks('ArticleHandler::view::galley');
			if (is_array($galleyHooks)) {
				foreach ($galleyHooks as $callbacks) {
					if (!is_array($callbacks)) {
						continue;
					}
					foreach ($callbacks as $callback) {
						if (!is_array($callback) || !isset($callback[0]) || !is_object($callback[0])) {
							continue;
						}
						$obj = $callback[0];
						$nameLower = method_exists($obj, 'getName') ? strtolower((string) $obj->getName()) : strtolower(get_class($obj));
						if (in_array($nameLower, $nonXmlViewers, true) || isset($seen[$nameLower])) {
							continue;
						}
						if (preg_match('/lens|xml|jats/i', $nameLower) || preg_match('/lens|xml|jats/i', get_class($obj))) {
							$seen[$nameLower] = true;
							$displayName = method_exists($obj, 'getDisplayName')
								? (string) $obj->getDisplayName()
								: get_class($obj);
							$conflicts[] = [
								'name' => method_exists($obj, 'getName') ? (string) $obj->getName() : get_class($obj),
								'displayName' => $displayName,
							];
						}
					}
				}
			}
		} catch (Throwable $e) {
			// Non-fatal fallback
		}

		return $conflicts;
	}

	/**
	 * Register the plugin
	 *
	 * @param $category string Plugin category
	 * @param $path string Plugin path
	 * @param $mainContextId ?integer
	 * @return bool True on successful registration false otherwise
	 */
	function register($category, $path, $mainContextId = null)
	{

		if (parent::register($category, $path, $mainContextId)) {
			if ($this->getEnabled($mainContextId)) {
				$this->addLocaleData();
				// Register callbacks.
				HookRegistry::register('TemplateManager::fetch', array($this, 'templateFetchCallback'));
				HookRegistry::register('LoadHandler', array($this, 'callbackLoadHandler'));
				HookRegistry::register('Schema::get::publication', array($this, 'addToPublicationSchema'));
				HookRegistry::register('Form::config::before', array($this, 'addElocationFieldToIssueEntryForm'));
				$this->_registerTemplateResource();

				$contextId = ($mainContextId === null) ? $this->getCurrentContextId() : $mainContextId;
				if ((bool) $this->getSetting($contextId, 'enableXmlGalleyViewer')) {
					HookRegistry::register('ArticleHandler::view::galley', array($this, 'articleGalleyCallback'));
					HookRegistry::register('IssueHandler::view::galley', array($this, 'issueGalleyCallback'));
					HookRegistry::register('ArticleHandler::download', array($this, 'articleGalleyDownloadCallback'), HOOK_SEQUENCE_LATE);
				}
			}
			return true;
		}
		return false;
	}

	/**
	 * Returns the base URL path for the bundled Lens viewer assets.
	 *
	 * @param PKPRequest $request
	 * @return string
	 */
	public function getLensPath($request)
	{
		return $request->getBaseUrl() . '/' . $this->getPluginPath() . '/assets/lens';
	}

	/**
	 * Returns the jQuery URL bundled with OJS core.
	 *
	 * @param PKPRequest $request
	 * @return string
	 */
	private function _getJQueryUrl($request)
	{
		$min = Config::getVar('general', 'enable_minified') ? '.min' : '';
		return $request->getBaseUrl() . '/lib/pkp/lib/vendor/components/jquery/jquery' . $min . '.js';
	}

	/** @var string|null Cached asset cache-buster version */
	private $_assetVersionCache = null;

	/**
	 * Returns the plugin release version from version.xml.
	 *
	 * @return string
	 */
	public function getPluginVersion()
	{
		$versionXmlPath = $this->getPluginPath() . '/version.xml';
		if (is_file($versionXmlPath)) {
			$versionXml = @simplexml_load_file($versionXmlPath);
			if ($versionXml && isset($versionXml->release)) {
				return trim((string) $versionXml->release);
			}
		}
		return '1.0.0';
	}

	/**
	 * Returns a cache-busting token combining version.xml `<release>` with the
	 * latest modification timestamp across CSS/JS assets, so both version bumps
	 * and direct asset updates automatically invalidate browser caches.
	 *
	 * @return string
	 */
	public function getAssetVersion()
	{
		if ($this->_assetVersionCache !== null) {
			return $this->_assetVersionCache;
		}
		$release = $this->getPluginVersion();
		$maxMtime = 0;
		$assetsDir = $this->getPluginPath() . '/assets';
		if (is_dir($assetsDir)) {
			foreach (['css', 'js', 'lens'] as $sub) {
				$dir = $assetsDir . '/' . $sub;
				if (!is_dir($dir)) {
					continue;
				}
				$it = new RecursiveIteratorIterator(
					new RecursiveDirectoryIterator($dir, RecursiveDirectoryIterator::SKIP_DOTS)
				);
				foreach ($it as $file) {
					if (!$file->isFile()) {
						continue;
					}
					$ext = strtolower($file->getExtension());
					if ($ext === 'css' || $ext === 'js') {
						$mt = (int) $file->getMTime();
						if ($mt > $maxMtime) {
							$maxMtime = $mt;
						}
					}
				}
			}
		}
		$this->_assetVersionCache = $maxMtime > 0 ? ($release . '.' . $maxMtime) : $release;
		return $this->_assetVersionCache;
	}

	/**
	 * Returns the plugin asset version for cache-busting.
	 *
	 * @return string
	 */
	private function _getPluginVersion()
	{
		return $this->getAssetVersion();
	}

	/**
	 * Callback that renders an article XML galley using JATSWizard's bundled Lens viewer.
	 *
	 * @param string $hookName
	 * @param array $args
	 * @return bool
	 */
	public function articleGalleyCallback($hookName, $args)
	{
		$request =& $args[0];
		$issue =& $args[1];
		$galley =& $args[2];
		$submission =& $args[3];

		if ($galley && in_array($galley->getFileType(), array('application/xml', 'text/xml'))) {
			$templateMgr = TemplateManager::getManager($request);
			$galleyPublication = null;
			foreach ($submission->getData('publications') as $publication) {
				if ($publication->getId() === $galley->getData('publicationId')) {
					$galleyPublication = $publication;
					break;
				}
			}
			$templateMgr->assign(array(
				'pluginLensPath' => $this->getLensPath($request),
				'pluginVersion' => $this->_getPluginVersion(),
				'displayTemplatePath' => $this->getTemplateResource('galleyDisplay.tpl'),
				'pluginUrl' => $request->getBaseUrl() . '/' . $this->getPluginPath(),
				'galleyFile' => $galley->getFile(),
				'issue' => $issue,
				'article' => $submission,
				'bestId' => $submission->getBestId(),
				'isLatestPublication' => $submission->getData('currentPublicationId') === $galley->getData('publicationId'),
				'galleyPublication' => $galleyPublication,
				'galley' => $galley,
				'jQueryUrl' => $this->_getJQueryUrl($request),
			));
			$templateMgr->display($this->getTemplateResource('articleGalley.tpl'));
			return true;
		}

		return false;
	}

	/**
	 * Callback that renders an issue XML galley using JATSWizard's bundled Lens viewer.
	 *
	 * @param string $hookName
	 * @param array $args
	 * @return bool
	 */
	public function issueGalleyCallback($hookName, $args)
	{
		$request =& $args[0];
		$issue =& $args[1];
		$galley =& $args[2];

		if ($galley && in_array($galley->getFileType(), array('application/xml', 'text/xml'))) {
			$templateMgr = TemplateManager::getManager($request);
			$templateMgr->assign(array(
				'pluginLensPath' => $this->getLensPath($request),
				'pluginVersion' => $this->_getPluginVersion(),
				'displayTemplatePath' => $this->getTemplateResource('galleyDisplay.tpl'),
				'pluginUrl' => $request->getBaseUrl() . '/' . $this->getPluginPath(),
				'galleyFile' => $galley->getFile(),
				'issue' => $issue,
				'galley' => $galley,
				'jQueryUrl' => $this->_getJQueryUrl($request),
			));
			$templateMgr->display($this->getTemplateResource('issueGalley.tpl'));
			return true;
		}

		return false;
	}

	/**
	 * Streams the XML galley with rewritten dependent image URLs, ojs:// URLs,
	 * and journal/issue template placeholders for the Lens viewer.
	 *
	 * @param string $hookName
	 * @param array $args
	 * @return bool
	 */
	public function articleGalleyDownloadCallback($hookName, $args)
	{
		$article =& $args[0];
		$galley =& $args[1];
		$fileId =& $args[2];
		$request = Application::get()->getRequest();

		if ($galley && in_array($galley->getFileType(), array('application/xml', 'text/xml')) && $galley->getFileId() == $fileId) {
			if (!HookRegistry::call('JatsWizardPlugin::articleDownload', array($article, &$galley, &$fileId))) {
				$xmlContents = $this->_getGalleyXmlContents($request, $galley);
				header('Content-Type: application/xml; charset=UTF-8');
				header('Content-Length: ' . strlen($xmlContents));
				header('Content-Disposition: inline');
				header('Cache-Control: private');
				header('Pragma: public');
				echo $xmlContents;
				$returner = true;
				HookRegistry::call('JatsWizardPlugin::articleDownloadFinished', array(&$returner));
			}
			return true;
		}

		return false;
	}

	/**
	 * Reads the XML galley file and rewrites dependent media URLs and ojs:// references.
	 *
	 * @param PKPRequest $request
	 * @param ArticleGalley $galley
	 * @return string
	 */
	protected function _getGalleyXmlContents($request, $galley)
	{
		$submissionFile = $galley->getFile();
		$fileService = Services::get('file');
		$file = $fileService->get($submissionFile->getData('fileId'));
		$contents = $fileService->fs->read($file->path);

		// Replace dependent media file references (images, etc.)
		import('lib.pkp.classes.submission.SubmissionFile');
		$embeddableFilesIterator = Services::get('submissionFile')->getMany([
			'assocTypes' => [ASSOC_TYPE_SUBMISSION_FILE],
			'assocIds' => [$submissionFile->getId()],
			'fileStages' => [SUBMISSION_FILE_DEPENDENT],
			'includeDependentFiles' => true,
		]);
		$embeddableFiles = iterator_to_array($embeddableFilesIterator);
		$referredArticle = $referredPublication = null;
		$submissionDao = DAORegistry::getDAO('SubmissionDAO');
		$publicationService = Services::get('publication');
		foreach ($embeddableFiles as $embeddableFile) {
			if (!$referredArticle || !$referredPublication || $referredPublication->getData('submissionId') != $referredArticle->getId() || $referredPublication->getId() != $galley->getData('publicationId')) {
				$referredPublication = $publicationService->get($galley->getData('publicationId'));
				$referredArticle = $submissionDao->getById($referredPublication->getData('submissionId'));
			}
			$fileUrl = $request->url(null, 'article', 'download', [$referredArticle->getBestArticleId(), $galley->getBestGalleyId(), $embeddableFile->getId()]);
			$rawName = (string) $embeddableFile->getLocalizedData('name');
			$encodedPattern = preg_quote(rawurlencode($rawName), '/');
			$plainPattern = preg_quote($rawName, '/');
			$namePattern = ($encodedPattern === $plainPattern)
				? $encodedPattern
				: ('(?:' . $encodedPattern . '|' . $plainPattern . ')');

			$replaced = preg_replace(
				'/([Ss][Rr][Cc]|[Hh][Rr][Ee][Ff]|[Dd][Aa][Tt][Aa])\s*=\s*"([^"]*' . $namePattern . ')"/',
				'\1="' . $fileUrl . '"',
				$contents
			);
			if ($replaced !== null) {
				$contents = $replaced;
			} else {
				self::log('ERROR', 'PREG error rewriting dependent file URL in XML galley', ['error' => preg_last_error()]);
			}
		}

		// Perform replacement for ojs://... URLs
		$replacedOjs = preg_replace_callback(
			'/(<[^<>]*")[Oo][Jj][Ss]:\/\/([^"]+)("[^<>]*>)/',
			array($this, '_handleGalleyOjsUrl'),
			$contents
		);
		if ($replacedOjs !== null) {
			$contents = $replacedOjs;
		}

		// Perform variable replacement for journal, issue, site info
		$issueDao = DAORegistry::getDAO('IssueDAO');
		$issue = $issueDao->getBySubmissionId($galley->getData('submissionId'));
		$journal = $request->getJournal();
		$site = $request->getSite();

		$paramArray = array(
			'issueTitle' => $issue ? $issue->getIssueIdentification() : __('editor.article.scheduleForPublication.toBeAssigned'),
			'journalTitle' => $journal ? $journal->getLocalizedName() : '',
			'siteTitle' => $site ? $site->getLocalizedTitle() : '',
			'currentUrl' => $request->getRequestUrl(),
		);
		foreach ($paramArray as $key => $value) {
			$contents = str_replace('{$' . $key . '}', $value, $contents);
		}

		return $contents;
	}

	/**
	 * Rewrites ojs:// URLs found inside XML galleys.
	 *
	 * @param array $matchArray
	 * @return string
	 */
	public function _handleGalleyOjsUrl($matchArray)
	{
		$request = Application::get()->getRequest();
		$url = $matchArray[2];
		$anchor = null;
		if (($i = strpos($url, '#')) !== false) {
			$anchor = substr($url, $i + 1);
			$url = substr($url, 0, $i);
		}
		$urlParts = explode('/', $url);
		if (isset($urlParts[0])) {
			switch (strtolower_codesafe($urlParts[0])) {
				case 'journal':
					$url = $request->url(
						isset($urlParts[1]) ? $urlParts[1] : $request->getRequestedJournalPath(),
						null,
						null,
						null,
						null,
						$anchor
					);
					break;
				case 'article':
					if (isset($urlParts[1])) {
						$url = $request->url(null, 'article', 'view', $urlParts[1], null, $anchor);
					}
					break;
				case 'issue':
					if (isset($urlParts[1])) {
						$url = $request->url(null, 'issue', 'view', $urlParts[1], null, $anchor);
					} else {
						$url = $request->url(null, 'issue', 'current', null, null, $anchor);
					}
					break;
				case 'sitepublic':
					array_shift($urlParts);
					import('classes.file.PublicFileManager');
					$publicFileManager = new PublicFileManager();
					$url = $request->getBaseUrl() . '/' . $publicFileManager->getSiteFilesPath() . '/' . implode('/', $urlParts) . ($anchor ? '#' . $anchor : '');
					break;
				case 'public':
					array_shift($urlParts);
					$journal = $request->getJournal();
					import('classes.file.PublicFileManager');
					$publicFileManager = new PublicFileManager();
					$url = $request->getBaseUrl() . '/' . $publicFileManager->getContextFilesPath($journal->getId()) . '/' . implode('/', $urlParts) . ($anchor ? '#' . $anchor : '');
					break;
			}
		}
		return $matchArray[1] . $url . $matchArray[3];
	}

	/**
	 * Get plugin URL
	 * @param $request PKPRequest
	 * @return string
	 */
	function getPluginUrl($request)
	{
		return $request->getBaseUrl() . '/' . $this->getPluginPath();
	}

	public function callbackLoadHandler($hookName, $args)
	{
		$page = $args[0];
		$op = $args[1];


		$allowedOps = [
			'wizard',
			'finish',
			'unpackxml',
			'engine',
			'saveMark',
			'createGalley',
			'createGalleyForm',
			'directXmlEditor',
			'directXmlEditorData',
			'directXmlEditorSave',
			'directXmlEditorImg',
		];
		if ($page == "jatsWizard" && in_array($op, $allowedOps, true)) {
			define('HANDLER_CLASS', 'WizardHandler');
			define('JATS_WIZARD_PLUGIN_NAME', $this->getName());
			$args[2] = $this->getPluginPath() . '/' . 'WizardHandler.inc.php';
			return false;
		}
		return false;
	}

	/**
	 * Add the custom elocationId property to the OJS Publication schema.
	 *
	 * @param string $hookName
	 * @param array $args
	 * @return bool
	 */
	public function addToPublicationSchema($hookName, $args)
	{
		$schema =& $args[0];
		$schema->properties->elocationId = (object) [
			'type' => 'string',
			'apiSummary' => true,
			'validation' => ['nullable'],
		];
		$schema->properties->pageCount = (object) [
			'type' => 'string',
			'apiSummary' => true,
			'validation' => ['nullable'],
		];
		$schema->properties->jatsAffiliations = (object) [
			'type' => 'string',
			'apiSummary' => false,
			'validation' => ['nullable'],
		];
		$schema->properties->jatsFrontMeta = (object) [
			'type' => 'string',
			'apiSummary' => false,
			'validation' => ['nullable'],
		];
		return false;
	}

	/**
	 * Add the "Article number / e-location" field to the Publication -> Issue form.
	 *
	 * @param string $hookName
	 * @param \PKP\components\forms\FormComponent $form
	 * @return bool
	 */
	public function addElocationFieldToIssueEntryForm($hookName, $form)
	{
		if (!defined('FORM_ISSUE_ENTRY') || $form->id !== FORM_ISSUE_ENTRY) {
			return false;
		}

		$elocationValue = '';
		if (!empty($form->action) && preg_match('#/publications/(\d+)#', (string) $form->action, $matches)) {
			$publication = Services::get('publication')->get((int) $matches[1]);
			if ($publication) {
				$elocationValue = (string) $publication->getData('elocationId');
			}
		}

		$position = defined('FIELD_POSITION_AFTER') ? [FIELD_POSITION_AFTER, 'pages'] : [];
		$form->addField(
			new \PKP\components\forms\FieldText('elocationId', [
				'label' => __('plugins.generic.jatsWizard.publication.elocationId'),
				'description' => __('plugins.generic.jatsWizard.publication.elocationId.description'),
				'value' => $elocationValue,
				'size' => 'small',
			]),
			$position
		);

		return false;
	}

	/**
	 * Adds additional links to submission files grid row
	 * @param $hookName string The name of the invoked hook
	 * @param $args array Hook parameters
	 */
	public function templateFetchCallback($hookName, $params)
	{
		$request = $this->getRequest();
		$dispatcher = $request->getDispatcher();

		$templateMgr = $params[0];
		$resourceName = $params[1];

		if ($resourceName == 'controllers/grid/gridRow.tpl') {
			/* @var $row GridRow */
			$row = $templateMgr->getTemplateVars('row');
			$data = $row->getData();
			if (is_array($data) && (isset($data['submissionFile']))) {

				$submissionFile = $data['submissionFile'];
				$fileExtension = strtolower($submissionFile->getData('mimetype'));
				self::log('INFO', 'Checking file extension for wizard action', ['extension' => $fileExtension]);
				// Ensure that the conversion is run on the appropriate workflow stage
				$stageId = (int) $request->getUserVar('stageId');
				$submissionId = $submissionFile->getData('submissionId');
				$submission = Services::get('submission')->get($submissionId);
				/** @var $submission Submission */
				$submissionStageId = $submission->getData('stageId');
				$roles = $request->getUser()->getRoles($request->getContext()->getId());

				$accessAllowed = false;
				foreach ($roles as $role) {
					if (in_array($role->getId(), [ROLE_ID_MANAGER, ROLE_ID_SUB_EDITOR, ROLE_ID_ASSISTANT])) {
						$accessAllowed = true;
						break;
					}
				}
				if (
					in_array(strtolower($fileExtension), static::getSupportedMimetypes()) && // show only for files with docx extension
					$accessAllowed && // only for those that have access according to the DOCXConverterHandler rules
					in_array($stageId, $this->getAllowedWorkflowStages()) && // only for stage ids copyediting or higher
					in_array($submissionStageId, $this->getAllowedWorkflowStages()) // only if submission has correspondent stage id
				) {
					// Add the link to the wizard
					if ($fileExtension == 'application/zip') {

						$urlUnpack = $dispatcher->url($request, ROUTE_PAGE, null, 'jatsWizard', 'unpackxml', null, [
							'submissionFileId' => $submissionFile->getId(),
							'submissionId' => $submissionId,
							'stageId' => $stageId
						]);

						$unpackAction = new LinkAction(
							'unpackxml',
							new RedirectAction($urlUnpack),
							__('plugins.generic.jatsWizard.button.jatsExport')
						);

						$row->addAction($unpackAction);
					}
					$urlWizard = $dispatcher->url($request, ROUTE_PAGE, null, 'jatsWizard', 'wizard', null, [
						'submissionFileId' => $submissionFile->getId(),
						'submissionId' => $submissionId,
						'stageId' => $stageId
					]);

					$wizardAction = new LinkAction(
						'wizard',
						new RedirectAction($urlWizard),
						__('plugins.generic.jatsWizard.button.launchWizard')
					);

					$row->addAction($wizardAction);
				} else if (in_array(strtolower($fileExtension), ['text/xml', 'application/xml'], true)) {
					$fileStage = SUBMISSION_FILE_PRODUCTION_READY;
					import('lib.pkp.classes.linkAction.request.OpenWindowAction');
					if ($accessAllowed) {
						$this->_editXmlAction($row, $dispatcher, $request, $submissionFile, $stageId);
					}
					$this->_createGalleyAction($row, $dispatcher, $request, $submissionFile, $stageId, $fileStage);
				}
			}
		}
	}

	private function _editXmlAction($row, Dispatcher $dispatcher, PKPRequest $request, $submissionFile, int $stageId): void
	{
		$actionArgs = array(
			'submissionId' => $submissionFile->getData('submissionId'),
			'submissionFileId' => $submissionFile->getData('id'),
			'stageId' => $stageId ?: WORKFLOW_STAGE_ID_PRODUCTION,
		);
		$row->addAction(new LinkAction(
			'directXmlEditor',
			new OpenWindowAction(
				$dispatcher->url(
					$request,
					ROUTE_PAGE,
					null,
					'jatsWizard',
					'directXmlEditor',
					null,
					$actionArgs
				)
			),
			__('plugins.generic.jatsWizard.button.editXml'),
			null
		));
	}
	private function _createGalleyAction($row, Dispatcher $dispatcher, PKPRequest $request, $submissionFile, int $stageId, int $fileStage): void
	{

		$actionArgs = array(
			'submissionId' => $submissionFile->getData('submissionId'),
			'stageId' => $stageId,
			'fileStage' => $fileStage,
			'submissionFileId' => $submissionFile->getData('id')
		);
		$row->addAction(new LinkAction(
			'createGalleyForm',
			new AjaxModal(
				$dispatcher->url(
					$request,
					ROUTE_PAGE,
					null,
					'jatsWizard',
					'createGalleyForm',
					null,
					$actionArgs
				),
				__('submission.layout.newGalley')
			),
			__('plugins.generic.jatsWizard.links.createGalley'),
			null
		));
	}

	public function getAllowedWorkflowStages()
	{
		return [
			WORKFLOW_STAGE_ID_EDITING,
			WORKFLOW_STAGE_ID_PRODUCTION
		];
	}

	/**
	 * Write a structured log message to the PHP error log.
	 * 
	 * @param string $level Log level (e.g., 'INFO', 'DEBUG', 'ERROR')
	 * @param string $message The log message
	 * @param array $context Additional context data to be JSON encoded
	 */
	public static function log($level, $message, $context = [])
	{
		$logLevel = Config::getVar('jats_wizard', 'log_level', 'INFO');
		if (strtoupper($level) === 'DEBUG' && strtoupper($logLevel) !== 'DEBUG') {
			return;
		}

		$logMessage = sprintf('[JATSWizard] [%s] %s', strtoupper($level), $message);
		if (!empty($context)) {
			$logMessage .= ' | Context: ' . json_encode($context, JSON_UNESCAPED_UNICODE);
		}
		error_log($logMessage);
	}

	/**
	 * @return string[] MIME type supported by the plugin for conversion
	 */
	public static function getSupportedMimetypes()
	{
		return [
			'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
			'application/zip'
		];
	}
}
