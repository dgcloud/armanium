// Source of truth for UI strings. {name}-style placeholders are filled by t().
export const en = {
  loading: 'Loading…',
  skipToContent: 'Skip to main content',

  loginSubtitle: 'Sign in to continue',
  username: 'Username',
  password: 'Password',
  loginButton: 'Sign in',
  loggingIn: 'Signing in…',
  loginError: 'Wrong username or password.',
  loginNetworkError: 'Could not reach the server. Try again later.',

  language: 'Language',
  searchLabel: 'Search all sites',
  searchPlaceholder: 'Search all sites…',
  searchButton: 'Search',
  logout: 'Log out',

  panelBrowse: 'Browse',
  panelDetails: 'Details',
  panelEmpty: 'Nothing selected.',
  hidePanel: 'Hide {name}',
  showPanel: 'Show {name}',
  resizePanel: 'Resize {name}',

  browseTitle: 'Browse',
  browseText: 'Folders and documents will appear here.',
  searchTitle: 'Search',
  searchText: 'Search results will appear here.',
  documentTitle: 'Document',
  documentText: 'The document view will appear here.',
};

export type Messages = typeof en;
