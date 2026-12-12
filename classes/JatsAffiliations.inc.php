<?php

/**
 * @file plugins/generic/jatsWizard/classes/JatsAffiliations.inc.php
 *
 * Helper para modelar, normalizar, deduplicar y serializar el catálogo de
 * filiaciones (con granularidad SciELO SPS 1.9) y su asignación N:M a autores,
 * así como los múltiples autores de correspondencia.
 *
 * Compatible con PHP 7.3 / 7.4 y OJS 3.3.
 */

class JatsAffiliations
{
	const SCHEMA_VERSION = 1;

	/**
	 * Decodifica una estructura jatsAffiliations desde JSON string o array.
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
		if (!isset($raw['affiliations']) && !isset($raw['authorMap']) && !isset($raw['correspondingAuthorIds'])) {
			return null;
		}
		return self::normalize($raw);
	}

	/**
	 * Serializa la estructura normalizada a JSON UTF-8.
	 *
	 * @param array $data
	 * @return string
	 */
	public static function encode(array $data)
	{
		return json_encode(self::normalize($data), JSON_UNESCAPED_UNICODE);
	}

	/**
	 * Normaliza y sanea una estructura de filiaciones y mapeos de autores.
	 * Renumera los IDs a aff-1..aff-N respetando el orden y remapeando authorMap.
	 *
	 * @param array $payload
	 * @param array|null $validAuthorIds Lista opcional de IDs de autores válidos
	 * @return array
	 */
	public static function normalize(array $payload, $validAuthorIds = null)
	{
		$rawAffiliations = isset($payload['affiliations']) && is_array($payload['affiliations'])
			? $payload['affiliations']
			: [];
		$rawAuthorMap = isset($payload['authorMap']) && is_array($payload['authorMap'])
			? $payload['authorMap']
			: [];
		$rawCorrespIds = isset($payload['correspondingAuthorIds']) && is_array($payload['correspondingAuthorIds'])
			? $payload['correspondingAuthorIds']
			: null;
		$rawCorrespNotes = isset($payload['correspNotes']) && is_array($payload['correspNotes'])
			? $payload['correspNotes']
			: [];

		$validAuthorSet = null;
		if (is_array($validAuthorIds)) {
			$validAuthorSet = [];
			foreach ($validAuthorIds as $aid) {
				$validAuthorSet[(string) $aid] = true;
			}
		}

		$normalizedAffs = [];
		$idRemap = [];
		$counter = 1;

		foreach ($rawAffiliations as $idx => $item) {
			if (!is_array($item)) {
				continue;
			}
			$oldId = isset($item['id']) && trim((string) $item['id']) !== ''
				? trim((string) $item['id'])
				: 'aff-' . ($idx + 1);

			$original = self::cleanString($item['original'] ?? '');
			$orgname = self::cleanString($item['orgname'] ?? '');
			$orgdiv1 = self::cleanString($item['orgdiv1'] ?? '');
			$orgdiv2 = self::cleanString($item['orgdiv2'] ?? '');
			$city = self::cleanString($item['city'] ?? '');
			$state = self::cleanString($item['state'] ?? '');
			$countryCode = strtoupper(self::cleanString($item['countryCode'] ?? ''));
			if (!preg_match('/^[A-Z]{2}$/', $countryCode)) {
				$countryCode = '';
			}
			$countryName = self::cleanString($item['countryName'] ?? '');

			// Si no hay texto original pero sí campos estructurados, componerlo automáticamente
			if ($original === '') {
				$parts = array_values(array_filter([
					$orgdiv2,
					$orgdiv1,
					$orgname,
					$city,
					$state,
					$countryName,
				], function ($v) {
					return $v !== '';
				}));
				$original = implode(', ', $parts);
			}

			// Descartar filas completamente vacías
			if ($original === '' && $orgname === '' && $orgdiv1 === '' && $orgdiv2 === '' && $city === '' && $state === '' && $countryCode === '' && $countryName === '') {
				continue;
			}

			$newId = 'aff-' . $counter;
			$counter++;
			$idRemap[$oldId] = $newId;

			$normalizedAffs[] = [
				'id' => $newId,
				'original' => $original,
				'orgname' => $orgname,
				'orgdiv1' => $orgdiv1,
				'orgdiv2' => $orgdiv2,
				'city' => $city,
				'state' => $state,
				'countryCode' => $countryCode,
				'countryName' => $countryName,
			];
		}

		$normalizedAuthorMap = [];
		foreach ($rawAuthorMap as $authorId => $affIds) {
			$aid = (string) $authorId;
			if ($validAuthorSet !== null && !isset($validAuthorSet[$aid])) {
				continue;
			}
			if (!is_array($affIds)) {
				$affIds = [];
			}
			$mapped = [];
			foreach ($affIds as $oldAffId) {
				$key = trim((string) $oldAffId);
				if (isset($idRemap[$key]) && !in_array($idRemap[$key], $mapped, true)) {
					$mapped[] = $idRemap[$key];
				}
			}
			$normalizedAuthorMap[$aid] = $mapped;
		}

		$normalizedCorrespIds = null;
		if ($rawCorrespIds !== null) {
			$normalizedCorrespIds = [];
			foreach ($rawCorrespIds as $cid) {
				$cidStr = (string) $cid;
				if ($cidStr === '') {
					continue;
				}
				if ($validAuthorSet !== null && !isset($validAuthorSet[$cidStr])) {
					continue;
				}
				if (!in_array($cidStr, $normalizedCorrespIds, true)) {
					$normalizedCorrespIds[] = $cidStr;
				}
			}
		}

		$normalizedCorrespNotes = [];
		foreach ($rawCorrespNotes as $authorId => $note) {
			$aid = (string) $authorId;
			if ($validAuthorSet !== null && !isset($validAuthorSet[$aid])) {
				continue;
			}
			$cleanNote = self::cleanString($note);
			if ($cleanNote !== '') {
				$normalizedCorrespNotes[$aid] = $cleanNote;
			}
		}

		$result = [
			'version' => self::SCHEMA_VERSION,
			'affiliations' => $normalizedAffs,
			'authorMap' => $normalizedAuthorMap,
			'correspNotes' => $normalizedCorrespNotes,
		];
		if ($normalizedCorrespIds !== null) {
			$result['correspondingAuthorIds'] = $normalizedCorrespIds;
		}

		return $result;
	}

	/**
	 * Construye la estructura inicial deduplicando las filiaciones nativas de los autores de OJS.
	 * Acepta tanto objetos Author de OJS como arrays asociativos (útil en tests).
	 *
	 * @param array $authors
	 * @param int|string|null $primaryContactId
	 * @return array
	 */
	public static function buildDefaultFromAuthors(array $authors, $primaryContactId = null)
	{
		$affiliations = [];
		$dedupIndex = []; // key => affId
		$authorMap = [];
		$correspondingAuthorIds = [];
		$counter = 1;

		$primaryIdStr = ($primaryContactId !== null && $primaryContactId !== '')
			? (string) $primaryContactId
			: null;

		foreach ($authors as $idx => $author) {
			$info = self::extractAuthorInfo($author, $idx);
			$aid = $info['id'];
			$authorMap[$aid] = [];

			if ($primaryIdStr !== null && $aid === $primaryIdStr) {
				$correspondingAuthorIds[] = $aid;
			}

			$affText = $info['affiliation'];
			$countryCode = $info['countryCode'];
			$countryName = $info['countryName'];

			if ($affText === '' && $countryCode === '' && $countryName === '') {
				continue;
			}

			$dedupKey = self::buildDedupKey($affText, $countryCode, $countryName);
			if (!isset($dedupIndex[$dedupKey])) {
				$affId = 'aff-' . $counter;
				$counter++;
				$dedupIndex[$dedupKey] = $affId;
				$affiliations[] = [
					'id' => $affId,
					'original' => $affText,
					'orgname' => '',
					'orgdiv1' => '',
					'orgdiv2' => '',
					'city' => '',
					'state' => '',
					'countryCode' => $countryCode,
					'countryName' => $countryName,
				];
			}

			$authorMap[$aid][] = $dedupIndex[$dedupKey];
		}

		return [
			'version' => self::SCHEMA_VERSION,
			'affiliations' => $affiliations,
			'authorMap' => $authorMap,
			'correspondingAuthorIds' => $correspondingAuthorIds,
			'correspNotes' => [],
		];
	}

	/**
	 * Fusiona una estructura guardada con la lista actual de autores de OJS.
	 * - Conserva el catálogo y las asignaciones guardadas.
	 * - Añade cualquier autor nuevo creado posteriormente en OJS con su filiación por defecto.
	 * - Garantiza que correspondingAuthorIds tenga valor (usando primaryContactId si no se guardó).
	 *
	 * @param array|null $saved
	 * @param array $authors
	 * @param int|string|null $primaryContactId
	 * @return array
	 */
	public static function resolveForAuthors($saved, array $authors, $primaryContactId = null)
	{
		if (empty($saved) || !is_array($saved)) {
			return self::buildDefaultFromAuthors($authors, $primaryContactId);
		}

		$data = self::normalize($saved);
		$affiliations = $data['affiliations'];
		$authorMap = $data['authorMap'];
		$correspNotes = $data['correspNotes'];

		$dedupIndex = [];
		$maxNum = 0;
		foreach ($affiliations as $aff) {
			$key = self::buildDedupKey($aff['original'], $aff['countryCode'], $aff['countryName']);
			if (!isset($dedupIndex[$key])) {
				$dedupIndex[$key] = $aff['id'];
			}
			if (preg_match('/^aff-(\d+)$/', $aff['id'], $m)) {
				$maxNum = max($maxNum, (int) $m[1]);
			}
		}

		$validAuthorIds = [];
		$primaryIdStr = ($primaryContactId !== null && $primaryContactId !== '')
			? (string) $primaryContactId
			: null;

		foreach ($authors as $idx => $author) {
			$info = self::extractAuthorInfo($author, $idx);
			$aid = $info['id'];
			$validAuthorIds[] = $aid;

			if (!array_key_exists($aid, $authorMap)) {
				$authorMap[$aid] = [];
				if ($info['affiliation'] !== '' || $info['countryCode'] !== '' || $info['countryName'] !== '') {
					$key = self::buildDedupKey($info['affiliation'], $info['countryCode'], $info['countryName']);
					if (!isset($dedupIndex[$key])) {
						$maxNum++;
						$newId = 'aff-' . $maxNum;
						$dedupIndex[$key] = $newId;
						$affiliations[] = [
							'id' => $newId,
							'original' => $info['affiliation'],
							'orgname' => '',
							'orgdiv1' => '',
							'orgdiv2' => '',
							'city' => '',
							'state' => '',
							'countryCode' => $info['countryCode'],
							'countryName' => $info['countryName'],
						];
					}
					$authorMap[$aid][] = $dedupIndex[$key];
				}
			}
		}

		$hasSavedCorresp = array_key_exists('correspondingAuthorIds', $data);
		$correspondingAuthorIds = $hasSavedCorresp
			? $data['correspondingAuthorIds']
			: (($primaryIdStr !== null && in_array($primaryIdStr, $validAuthorIds, true)) ? [$primaryIdStr] : []);

		return self::normalize([
			'version' => self::SCHEMA_VERSION,
			'affiliations' => $affiliations,
			'authorMap' => $authorMap,
			'correspondingAuthorIds' => $correspondingAuthorIds,
			'correspNotes' => $correspNotes,
		], $validAuthorIds);
	}

	/**
	 * Devuelve el texto plano de filiación para sincronizar con el campo nativo `affiliation` de OJS.
	 *
	 * @param int|string $authorId
	 * @param array $data
	 * @param string $separator
	 * @return string
	 */
	public static function formatAuthorPlainAffiliation($authorId, array $data, $separator = '; ')
	{
		$aid = (string) $authorId;
		$affIds = isset($data['authorMap'][$aid]) && is_array($data['authorMap'][$aid])
			? $data['authorMap'][$aid]
			: [];
		if (empty($affIds)) {
			return '';
		}

		$byId = [];
		foreach ($data['affiliations'] ?? [] as $aff) {
			if (!empty($aff['id'])) {
				$byId[$aff['id']] = $aff;
			}
		}

		$texts = [];
		foreach ($affIds as $affId) {
			if (!isset($byId[$affId])) {
				continue;
			}
			$text = trim((string) ($byId[$affId]['original'] ?? ''));
			if ($text !== '' && !in_array($text, $texts, true)) {
				$texts[] = $text;
			}
		}

		return implode($separator, $texts);
	}

	/**
	 * Devuelve el código ISO de país de la primera filiación asignada al autor (si tiene).
	 *
	 * @param int|string $authorId
	 * @param array $data
	 * @return string
	 */
	public static function getFirstAuthorCountryCode($authorId, array $data)
	{
		$aid = (string) $authorId;
		$affIds = isset($data['authorMap'][$aid]) && is_array($data['authorMap'][$aid])
			? $data['authorMap'][$aid]
			: [];
		if (empty($affIds)) {
			return '';
		}
		$byId = [];
		foreach ($data['affiliations'] ?? [] as $aff) {
			if (!empty($aff['id'])) {
				$byId[$aff['id']] = $aff;
			}
		}
		foreach ($affIds as $affId) {
			if (!empty($byId[$affId]['countryCode'])) {
				return (string) $byId[$affId]['countryCode'];
			}
		}
		return '';
	}

	/**
	 * Extrae metadatos básicos de un Author de OJS o array equivalente.
	 *
	 * @param mixed $author
	 * @param int $fallbackIndex
	 * @return array
	 */
	public static function extractAuthorInfo($author, $fallbackIndex = 0)
	{
		if (is_array($author)) {
			$id = isset($author['id']) ? (string) $author['id'] : (string) ($fallbackIndex + 1);
			$code = strtoupper(self::cleanString($author['countryCode'] ?? $author['country'] ?? ''));
			if (!preg_match('/^[A-Z]{2}$/', $code)) {
				$code = '';
			}
			return [
				'id' => $id,
				'givenName' => self::cleanString($author['givenName'] ?? ''),
				'familyName' => self::cleanString($author['familyName'] ?? ''),
				'email' => self::cleanString($author['email'] ?? ''),
				'orcid' => self::cleanString($author['orcid'] ?? ''),
				'affiliation' => self::cleanString($author['affiliation'] ?? ''),
				'countryCode' => $code,
				'countryName' => self::cleanString($author['countryName'] ?? ''),
			];
		}

		$id = method_exists($author, 'getId') && $author->getId() !== null
			? (string) $author->getId()
			: (string) ($fallbackIndex + 1);
		$givenName = method_exists($author, 'getLocalizedGivenName') ? self::cleanString($author->getLocalizedGivenName()) : '';
		$familyName = method_exists($author, 'getLocalizedFamilyName') ? self::cleanString($author->getLocalizedFamilyName()) : '';
		$email = method_exists($author, 'getEmail') ? self::cleanString($author->getEmail()) : '';
		$orcid = method_exists($author, 'getOrcid') ? self::cleanString($author->getOrcid()) : '';
		$affiliation = method_exists($author, 'getLocalizedAffiliation') ? self::cleanString($author->getLocalizedAffiliation()) : '';
		$countryCode = method_exists($author, 'getData') ? strtoupper(self::cleanString($author->getData('country'))) : '';
		if (!preg_match('/^[A-Z]{2}$/', $countryCode)) {
			$countryCode = '';
		}
		$countryName = method_exists($author, 'getCountryLocalized') ? self::cleanString($author->getCountryLocalized()) : '';

		return [
			'id' => $id,
			'givenName' => $givenName,
			'familyName' => $familyName,
			'email' => $email,
			'orcid' => $orcid,
			'affiliation' => $affiliation,
			'countryCode' => $countryCode,
			'countryName' => $countryName,
		];
	}

	/**
	 * Devuelve el mapa de países ISO 3166-1 alpha-2 => nombre localizado disponible en OJS 3.3.
	 *
	 * @return array
	 */
	public static function getCountryOptions()
	{
		$countries = [];
		if (class_exists('\Sokil\IsoCodes\IsoCodesFactory')) {
			try {
				$isoCodes = new \Sokil\IsoCodes\IsoCodesFactory();
				foreach ($isoCodes->getCountries() as $country) {
					$countries[$country->getAlpha2()] = $country->getLocalName();
				}
				asort($countries, SORT_LOCALE_STRING);
				return $countries;
			} catch (Throwable $e) {
				// Fallback debajo
			}
		}

		if (class_exists('DAORegistry')) {
			try {
				$countryDao = DAORegistry::getDAO('CountryDAO');
				if ($countryDao && method_exists($countryDao, 'getCountries')) {
					$list = $countryDao->getCountries();
					if (is_array($list)) {
						asort($list, SORT_LOCALE_STRING);
						return $list;
					}
				}
			} catch (Throwable $e) {
				// Fallback vacío
			}
		}

		return $countries;
	}

	/**
	 * Normaliza un string eliminando espacios sobrantes y etiquetas HTML.
	 *
	 * @param mixed $value
	 * @return string
	 */
	private static function cleanString($value)
	{
		$str = trim(strip_tags((string) $value));
		$str = html_entity_decode($str, ENT_QUOTES | ENT_HTML5, 'UTF-8');
		$str = preg_replace('/\s+/u', ' ', $str);
		return trim((string) $str);
	}

	/**
	 * Clave estable para deduplicar filiaciones equivalentes.
	 *
	 * @param string $original
	 * @param string $countryCode
	 * @param string $countryName
	 * @return string
	 */
	private static function buildDedupKey($original, $countryCode, $countryName)
	{
		$normOrig = function_exists('mb_strtolower')
			? mb_strtolower(trim($original), 'UTF-8')
			: strtolower(trim($original));
		$normCountry = $countryCode !== ''
			? strtolower($countryCode)
			: (function_exists('mb_strtolower') ? mb_strtolower(trim($countryName), 'UTF-8') : strtolower(trim($countryName)));
		return $normOrig . '|' . $normCountry;
	}
}
