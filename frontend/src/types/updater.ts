export interface UpdateInfo {
  currentVersion: string;
  latestVersion: string;
  hasUpdate: boolean;
  releaseName: string;
  releaseNotes: string;
  releaseUrl: string;
  assetName: string;
  assetUrl: string;
  checksumUrl: string;
  publishedAt: string;
  canAutoInstall: boolean;
}
