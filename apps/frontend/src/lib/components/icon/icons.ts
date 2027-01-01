// The icons in the folder `svg/material` are from Google Material Design icons/symbols and fall under the Apache V 2.0 license: https://github.com/google/material-design-icons/blob/master/LICENSE
//
// They are sourced from https://github.com/marella/material-design-icons/blob/main/svg/round/<file_name>.svg, where `file_name` is name of the SVG file. An icon found only among Material Symbols is sourced from https://fonts.gstatic.com/s/i/short-term/release/materialsymbolsrounded/<file_name>/default/24px.svg; its path is drawn in a `0 -960 960 960` box, so it is wrapped in `<g transform="translate(0 24) scale(.025)">` to fit the `0 0 24 24` one.
//
// The icons in the folder `svg/custom` use the same license as the main repository.
//
// NB. Icons must be contained in a subfolder of `svg` one level deep. Thus, 'icon(.ts)' and 'foo/bar/icon(.ts)' are not allowed, but 'foo/icon(.ts)' is.
//
// When adding new icons, keep in mind that they are expected to not contain any strokes (the color is applied to the fill) and to be monochromatic and have a 1:1 aspect ratio.
//
// An easy way to add icons is:
// 1. Put the file urls on their own lines in a text file, e.g.: https://raw.githubusercontent.com/marella/material-design-icons/main/svg/round/add.svg
// 2. Use `xargs -n 1 curl -O < urls.txt` to download them en masse.
// 3. Extract the svg contents from them with search and replace:
//    - Find:    <svg.*?>(.*)</svg>
//    - Replace: export default '$1';
// 4. Change the file suffices to `.ts`.
// 5. Move the file to the `svg/material` folder.
// 6. Add the icons' details to the `ICONS` object in `icons.ts` as, e.g. `add: ['material', 'add']`.

/** Supported icon names */
export type IconName = keyof typeof ICONS;

/** All the available icons and tuples of their folders and filenames without the SVG extension in the `svg` folder */
export const ICONS = {
  add: ['material', 'add'],
  alliance: ['material', 'link'],
  bookmark: ['material', 'bookmark_border'],
  bookmarked: ['material', 'bookmark'],
  bookmarks: ['material', 'bookmarks'],
  calendar: ['material', 'calendar_month'],
  candidate: ['material', 'person'],
  candidates: ['material', 'group'],
  check: ['material', 'check'],
  checkAll: ['material', 'done_all'],
  checkCircle: ['material', 'check_circle'],
  close: ['material', 'close'],
  collapse: ['material', 'expand_less'],
  compare: ['material', 'balance'],
  constituency: ['material', 'person_pin_circle'],
  copy: ['material', 'content_copy'],
  create: ['material', 'create'],
  crop: ['material', 'crop'],
  download: ['material', 'download'],
  dragHandle: ['material', 'drag_indicator'],
  editAnswers: ['material', 'edit_note'],
  election: ['material', 'how_to_vote'],
  expand: ['material', 'expand_more'],
  feedback: ['material', 'feedback'],
  filter: ['material', 'filter_alt'],
  fullscreen: ['material', 'fullscreen'],
  fullscreenExit: ['material', 'fullscreen_exit'],
  help: ['material', 'help'],
  hide: ['material', 'visibility_off'],
  home: ['material', 'home'],
  important: ['material', 'priority_high'],
  info: ['material', 'info'],
  language: ['material', 'language'],
  list: ['material', 'format_list_bulleted'],
  locked: ['material', 'lock'],
  login: ['material', 'login'],
  logout: ['material', 'logout'],
  mail: ['material', 'mail'],
  more: ['material', 'more_horiz'],
  move: ['material', 'drive_file_move'],
  moveDown: ['material', 'arrow_downward_alt'],
  moveUp: ['material', 'arrow_upward_alt'],
  menu: ['material', 'menu'],
  missingIcon: ['custom', 'missing_icon'],
  next: ['material', 'arrow_forward_ios'],
  opinion: ['custom', 'opinion'],
  organization: ['material', 'flag'],
  pause: ['material', 'pause'],
  photo: ['material', 'photo_camera'],
  pin: ['material', 'push_pin_outlined'],
  pinned: ['material', 'push_pin'],
  play: ['material', 'play_arrow'],
  previewProfile: ['material', 'switch_account'],
  previous: ['material', 'arrow_back_ios'],
  privacy: ['material', 'security'],
  profile: ['material', 'face'],
  removeFromList: ['material', 'playlist_remove'],
  required: ['material', 'error'],
  replay: ['material', 'replay'],
  research: ['material', 'science'],
  results: ['material', 'format_list_numbered'],
  rotateLeft: ['material', 'screen_rotation_up'],
  save: ['material', 'save'],
  saveOff: ['custom', 'save_off'],
  search: ['material', 'search'],
  settings: ['material', 'settings'],
  share: ['material', 'share'],
  show: ['material', 'visibility'],
  skip: ['custom', 'skip'],
  skipNext: ['material', 'skip_next'],
  skipPrevious: ['material', 'skip_previous'],
  sort: ['material', 'sort_by_alpha'],
  soundOff: ['material', 'volume_off'],
  soundOn: ['material', 'volume_up'],
  subtitlesOff: ['custom', 'subtitles_off'],
  subtitlesOn: ['custom', 'subtitles_on'],
  sync: ['material', 'sync'],
  text: ['material', 'article'],
  tip: ['material', 'lightbulb'],
  trash: ['material', 'delete'],
  uncheckAll: ['material', 'remove_done'],
  upload: ['material', 'upload'],
  videoOn: ['material', 'videocam'],
  videoOff: ['material', 'videocam_off'],
  warning: ['material', 'warning']
} as const;
