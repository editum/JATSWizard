<?php

/**
 * @file plugins/generic/jatsWizard/controllers/grid/form/JatsWizardArticleGalleyForm.inc.php
 *
 * Copyright (c) 2014-2019 Simon Fraser University
 * Copyright (c) 2003-2019 John Willinsky
 * Distributed under the GNU GPL v2. For full terms see the file docs/COPYING.
 *
 * @class JatsWizardArticleGalleyForm
 *
 * @see ArticleGalleyForm
 *
 * @brief Article galley editing form.
 */


import('lib.pkp.classes.form.Form');

class JatsWizardArticleGalleyForm extends Form
{
	/** @var the $_submission */
	var $_submission = null;

	/** @var Publication */
	var $_publication = null;


	/**
	 * Constructor.
	 * @param $request Request
	 * @param $plugin Plugin
	 * @param $publication
	 * @param $submission Submission
	 */
	function __construct($request, $plugin, $publication, $submission)
	{
		$this->_submission = $submission;
		$this->_publication = $publication;

		parent::__construct($plugin->getTemplateResource('JatsWizardArticleGalley.tpl'));

		AppLocale::requireComponents(LOCALE_COMPONENT_APP_EDITOR, LOCALE_COMPONENT_PKP_SUBMISSION);

		$this->addCheck(new FormValidator($this, 'label', 'required', 'editor.issues.galleyLabelRequired'));
		$this->addCheck(new FormValidatorPost($this));
		$this->addCheck(new FormValidatorCSRF($this));

		// Ensure a locale is provided and valid
		$journal = $request->getJournal();
		$this->addCheck(new FormValidator($this, 'galleyLocale', 'required', 'editor.issues.galleyLocaleRequired'),

		);
	}

	/**
	 * Display the form.
	 * @param $request
	 * @return string
	 */
	function fetch($request, $template = null, $display = false)
	{
		$context = $request->getJournal();
		$templateMgr = TemplateManager::getManager($request);
		$supportedLocales = (array) $context->getSupportedSubmissionLocaleNames();
		$submissionFileId = $request->getUserVar('submissionFileId');

		// Preseleccionar el idioma de la galerada a partir del atributo xml:lang del JATS XML
		$detectedGalleyLocale = $this->_submission ? $this->_submission->getLocale() : null;
		if ($submissionFileId) {
			try {
				$sourceFile = Services::get('submissionFile')->get($submissionFileId);
				if ($sourceFile && $sourceFile->getData('path')) {
					$xmlContent = Services::get('file')->fs->read($sourceFile->getData('path'));
					if ($xmlContent && preg_match('/<article\b[^>]*\bxml:lang=["\']([a-zA-Z]{2})(?:[_-][a-zA-Z]{2})?["\']/', $xmlContent, $m)) {
						$xmlLang = strtolower($m[1]);
						foreach (array_keys($supportedLocales) as $locKey) {
							if (strtolower(substr($locKey, 0, 2)) === $xmlLang) {
								$detectedGalleyLocale = $locKey;
								break;
							}
						}
					}
				}
			} catch (Throwable $e) {
				// Fallback al locale del envío
			}
		}

		$templateMgr->assign(array(
			'supportedLocales' => $supportedLocales,
			'galleyLocale' => $detectedGalleyLocale,
			'submissionId' => $this->_submission->getId(),
			'stageId' => $request->getUserVar('stageId'),
			'fileStage' => $request->getUserVar('fileStage'),
			'submissionFileId' => $submissionFileId,
			'publicationId' => $this->_publication->getId(),
			'datePublished' => $this->_publication->getData('datePublished'),
			'publisherInstitution' => $context->getData('publisherInstitution'),
			'onlineIssn' => $context->getData('onlineIssn')
		));

		return parent::fetch($request, $template, $display);
	}

	/**
	 * Assign form data to user-submitted data.
	 */
	function readInputData()
	{
		$this->readUserVars(array('label', 'galleyLocale', 'submissionFileId', 'fileStage', 'createArticlelMetaLicense', 'createArticlelMetaHistory', 'createJournalMeta', 'createFpage', 'createLpage', 'createDatePublished', 'onlineIssn', 'publisherInstitution'));
	}

	/**
	 * Create article galley and dependent files
	 * @return ArticleGalley The resulting article galley.
	 */
	function execute(...$functionArgs)
	{
		$submissionFileDao = DAORegistry::getDAO('SubmissionFileDAO');
		$articleGalleyDao = DAORegistry::getDAO('ArticleGalleyDAO');

		$request = Application::get()->getRequest();
		$context = $request->getJournal();
		$datePublished = $this->getData('createDatePublished') ? $this->getData('createDatePublished') : $this->getPublication()->getData('datePublished');

		$sourceFile = Services::get('submissionFile')->get($this->getData('submissionFileId'));

		$submissionDir = Services::get('submissionFile')->getSubmissionDir($this->getSubmission()->getData('contextId'), $this->getSubmission()->getId());
		$files_dir = Config::getVar('files', 'files_dir') . DIRECTORY_SEPARATOR;

		$origDocument = new DOMDocument('1.0', 'utf-8');
		$sourceFileContent = Services::get('file')->fs->read($sourceFile->getData('path'));
		$origDocument->loadXML($sourceFileContent);

		$tmpFile = tempnam(sys_get_temp_dir(), 'texture-update-xml');
		file_put_contents($tmpFile, $origDocument->saveXML());
		$newFileId = Services::get('file')->add($tmpFile, $files_dir . $submissionDir . DIRECTORY_SEPARATOR . uniqid() . '.xml');
		unlink($tmpFile);

		$articleGalley = $articleGalleyDao->newDataObject();
		$articleGalley->setData('publicationId', $this->_publication->getId());
		$articleGalley->setLabel($this->getData('label'));
		$articleGalley->setLocale($this->getData('galleyLocale'));
		$articleGalley = Services::get('galley')->add($articleGalley, $request);

		$newSubmissionFile = $submissionFileDao->newDataObject();
		$newSubmissionFile->setAllData(
			[
				'fileId' => $newFileId,
				'assocType' => ASSOC_TYPE_REPRESENTATION,
				'assocId' => $articleGalley->getId(),
				'fileStage' => SUBMISSION_FILE_PROOF,
				'uploaderUserId' => $request->getUser()->getId(),
				'mimetype' => $sourceFile->getData('mimetype'),
				'locale' => $sourceFile->getData('locale'),
				'genreId' => $sourceFile->getData('genreId'),
				'name' => $sourceFile->getData('name'),
				'submissionId' => $this->getSubmission()->getId()
			]
		);
		$newSubmissionFile = Services::get('submissionFile')->add($newSubmissionFile, $request);
		$articleGalley->setFileId($newSubmissionFile->getId());


		// Get dependent files of the XML source file

		$dependentFiles = Services::get('submissionFile')->getMany(['assocTypes' => [ASSOC_TYPE_SUBMISSION_FILE], 'assocIds' => [$sourceFile->getData('id')], 'submissionIds' => [$this->getSubmission()->getId()], 'fileStages' => [SUBMISSION_FILE_DEPENDENT], 'includeDependentFiles' => true,]);


		foreach ($dependentFiles as $dependentFile) {

			$newDependentFileId = Services::get('file')->add($files_dir . $dependentFile->getData('path'), $files_dir . $submissionDir . DIRECTORY_SEPARATOR . uniqid() . '.xml');

			$newDependentFile = $submissionFileDao->newDataObject();

			$newDependentFile->setAllData(
				[
					'fileId' => $newDependentFileId,
					'assocType' => ASSOC_TYPE_SUBMISSION_FILE,
					'assocId' => $newSubmissionFile->getData('id'),
					'fileStage' => SUBMISSION_FILE_DEPENDENT,
					'uploaderUserId' => $request->getUser()->getId(),
					'mimetype' => $dependentFile->getData('mimetype'),
					'locale' => $dependentFile->getData('locale'),
					'genreId' => $dependentFile->getData('genreId'),
					'name' => $dependentFile->getData('name'),
					'submissionId' => $this->getSubmission()->getId()
				]);

			Services::get('submissionFile')->add($newDependentFile, $request);

		}

		return $articleGalley;
	}

	function getSubmission()
	{
		return $this->_submission;
	}

	public function getCopyrightYear(Request $request)
	{
		$copyrightYear = null;
		switch ($request->getJournal()->getData('copyrightYearBasis')) {
			case 'submission':
				$copyrightYear = date('Y', strtotime($this->getPublication()->getData('datePublished')));
				break;
			case 'issue':
				if ($this->_publication->getData('issueId')) {
					$issueDao =& DAORegistry::getDAO('IssueDAO');
					$issue = $issueDao->getBySubmissionId($this->_submission->getId());
					if ($issue && $issue->getDatePublished()) {
						$copyrightYear = date('Y', strtotime($issue->getDatePublished()));
					}
				}
				break;
		}
		return $copyrightYear;
	}

	/**
	 * @return Publication|null
	 */
	public function getPublication(): ?Publication
	{
		return $this->_publication;
	}


}




