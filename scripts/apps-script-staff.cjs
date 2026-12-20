// The two-project deploy (#784): the staff project gets the code, and the
// bulletin sheet's own script gets google-apps-script/sheet/, which uses the
// staff project as a library pinned to the version this deploy saves.

// The sheet's manifest, with the library added. The library's ID comes from
// a secret at deploy time, so it's never in the repository.
const buildSheetManifest = (template, libraryId, version) => {
  const manifest = JSON.parse(template);
  manifest.dependencies = {
    ...manifest.dependencies,
    libraries: [{ userSymbol: 'Staff', libraryId, version: String(version) }],
  };
  return `${JSON.stringify(manifest, null, 2)}\n`;
};

// The version number in clasp's "Created version 12" message.
const parseCreatedVersion = (output) => {
  const match = String(output).match(/Created version (\d+)/);
  if (!match) {
    throw new Error('clasp did not report the version it created.');
  }
  return Number(match[1]);
};

// The library's version changes with every deploy, so the live sheet
// manifest is compared without it: a manifest that differs only there was
// put there by the last deploy.
const withoutLibraryVersion = (source) => {
  try {
    const manifest = JSON.parse(source);
    for (const library of manifest.dependencies?.libraries ?? []) {
      delete library.version;
    }
    return JSON.stringify(manifest);
  } catch {
    return source;
  }
};

// Stands for the version create-version saves, in the steps after it.
const SAVED_VERSION = '{saved version}';

// The deploy, in order, each step a clasp command in one project with either
// the code or the sheet's own script (sheet/). The staff project goes first:
// the code, a version, and its web app on that version. Any failure there
// stops the deploy before the sheet's script changes, so it keeps what it
// has. Then, until the old address is retired, the sheet's script gets the
// full code and the old deployment a version of it, as before, so app
// versions from before the switch keep the latest bulletin API. Last, the
// sheet's script is replaced with sheet/, using the staff project's new
// version as its library; the old deployment stays on its own version.
const planStaffDeploy = ({ sheetProjectId, staffProjectId, staffDeploymentId, oldDeploymentId, description }) => [
  { scriptId: staffProjectId, files: 'code', args: ['push', '--force'] },
  { scriptId: staffProjectId, files: 'code', args: ['create-version', description], savesVersion: true },
  {
    scriptId: staffProjectId,
    files: 'code',
    args: [
      'create-deployment',
      '--versionNumber',
      SAVED_VERSION,
      '--deploymentId',
      staffDeploymentId,
      '--description',
      description,
    ],
  },
  ...(oldDeploymentId
    ? [
        { scriptId: sheetProjectId, files: 'code', args: ['push', '--force'] },
        {
          scriptId: sheetProjectId,
          files: 'code',
          args: ['create-deployment', '--deploymentId', oldDeploymentId, '--description', description],
        },
      ]
    : []),
  { scriptId: sheetProjectId, files: 'sheet', args: ['push', '--force'] },
];

module.exports = {
  SAVED_VERSION,
  buildSheetManifest,
  parseCreatedVersion,
  planStaffDeploy,
  withoutLibraryVersion,
};
