// Interface translations (Arabic RTL / English LTR).
import { en2, ar2 } from './i18n-studio.js';
import { en3, ar3 } from './i18n-phase3.js';
import { en4, ar4 } from './i18n-phase4.js';
const en = {
  appName: 'Photo Studio Pro',
  tagline: 'Photo editor & graphic design studio — works offline',
  language: 'Language', theme: 'Theme', help: 'Help', settings: 'Settings', close: 'Close', more: 'More',
  confirm: 'Confirm', ok: 'OK', cancel: 'Cancel', apply: 'Apply', done: 'Done', create: 'Create', open: 'Open',
  rename: 'Rename', duplicate: 'Duplicate', delete: 'Delete', reset: 'Reset', resetAll: 'Reset all', save: 'Save',
  saveAs: 'Save as…', saved: 'Saved', saving: 'Saving…', savedAs: 'Saved as “{name}”', saveFailed: 'Could not save.',
  untitled: 'Untitled design', copySuffix: '(copy)',
  openPhoto: 'Open photo', openPhotoHint: 'Edit a picture from your device',
  takePhoto: 'Take photo', takePhotoHint: 'Use the camera',
  blankDesign: 'Custom size', blankDesignHint: 'Start an empty design',
  importProject: 'Import project', importProjectHint: '.pspro project or backup file',
  startWithSize: 'Start with a size', yourProjects: 'Your projects',
  noProjects: 'No projects yet. Open a photo or pick a size to start — everything is saved on this device.',
  comingNext: 'Coming next', comingNextHint: 'These studios are planned for upcoming phases and are not available yet.',
  notYet: 'Not yet', rm_effects: 'Artistic filters & effects library', rm_stickers: 'Stickers, frames & design elements',
  rm_collage: 'Collage maker', rm_draw: 'Drawing & painting studio', rm_select: 'Selection, cut-out & retouch tools',
  rm_print: 'Print studio (A4, ID & passport photos, PDF)', rm_templates: 'Ready-made templates', rm_bg: 'Background studio & eraser',
  storageUsed: 'Storage used', privacyNote: 'Your photos never leave this device.',
  online: 'Online', onlineReadyOffline: 'Ready to work offline', offlineMode: 'Offline mode',
  customSize: 'Custom size', width: 'Width', height: 'Height', pixels: 'Size in pixels.',
  noImagesFound: 'No supported image files were found.', opening: 'Opening…',
  imageLoadFailed: 'Could not open “{name}”.', importFailed: 'This file is not a valid project or backup.',
  importedProjects: 'Imported {n} project(s).', exportProjectFile: 'Export project file',
  confirmDeleteProject: 'Delete “{name}”? This cannot be undone.', restoredSession: 'Restored your last session',

  preset_square: 'Square post', preset_portrait: 'Portrait post', preset_story: 'Story / Status', preset_landscape: 'Full HD',
  preset_ytThumb: 'YouTube thumbnail', preset_fbCover: 'Facebook cover', preset_a4: 'A4 (300 DPI)', preset_photo4x6: 'Photo 10×15 cm',
  preset_title: 'Title', preset_gold: 'Gold', preset_silver: 'Silver', preset_neon: 'Neon', preset_fire: 'Fire',
  preset_outline: 'Outline', preset_label: 'Label', preset_luxury: 'Luxury',

  tool_select: 'Select', tool_photo: 'Photo', tool_text: 'Text', tool_shapes: 'Shapes', tool_adjust: 'Adjust',
  tool_looks: 'Looks', tool_crop: 'Crop', tool_canvas: 'Canvas', tool_layers: 'Layers',
  properties: 'Properties', layers: 'Layers', export: 'Export', undo: 'Undo', redo: 'Redo', home: 'Home',
  zoomIn: 'Zoom in', zoomOut: 'Zoom out', fitView: 'Fit to screen', zoom: 'Zoom', dropImages: 'Drop images to add them',
  renameProject: 'Rename project', renameLayer: 'Rename layer', dragToReorder: 'Drag to reorder', noLayers: 'No layers yet',

  design: 'Design', size: 'Size', transparentBg: 'Transparent background', backgroundColor: 'Background color',
  canvas: 'Canvas', canvasSize: 'Canvas size', resizeImage: 'Resize design', rotateLeft: 'Rotate left', rotateRight: 'Rotate right',
  flipH: 'Flip horizontal', flipV: 'Flip vertical', sizePresets: 'Size presets', sizePresetsHelp: 'Changes the canvas size; layers keep their size.',
  designHint: 'Tap a layer to edit it. Use the toolbar to add photos, text and shapes. Pinch or scroll to zoom.',
  canvasSizeHelp: 'Adds or trims space around the design without scaling it.',
  resizeHelp: 'Scales the whole design, including every layer.', keepAspect: 'Keep proportions', anchor: 'Anchor',

  adjust: 'Adjust', looks: 'Looks', crop: 'Crop', editText: 'Edit text', shapeStyle: 'Shape style',
  layerLocked: 'This layer is locked.', unlock: 'Unlock', lock: 'Lock', hide: 'Hide', show: 'Show',
  transform: 'Position & size', fontSizeShort: 'Size', wShort: 'W', hShort: 'H', rotation: 'Rotation',
  fitCanvas: 'Fit inside canvas', fillCanvas: 'Fill canvas', alignLeft: 'Align left', alignHCenter: 'Center', alignRight: 'Align right',
  alignTop: 'Align top', alignVCenter: 'Middle', alignBottom: 'Align bottom',
  appearance: 'Appearance', opacity: 'Opacity', blendMode: 'Blend mode', arrange: 'Arrange',
  bringFront: 'Bring to front', bringForward: 'Bring forward', sendBackward: 'Send backward', sendBack: 'Send to back',
  type_image: 'Photo', type_text: 'Text', type_shape: 'Shape',
  blend_source_over: 'Normal',

  selectImageFirst: 'Select a photo layer to use this tool.', noImageYet: 'Add a photo first.',
  selectTopImage: 'Select photo', addPhoto: 'Add photo', selectTextFirst: 'Select a text layer, or add a new one.', addText: 'Add text',
  defaultText: 'Your text',

  text: 'Text', addAnotherText: 'Add another text', textStyles: 'Styles', font: 'Font', importFont: 'Import font (TTF, OTF, WOFF)',
  fontImported: 'Font “{name}” added.', fontImportFailed: 'This font file could not be loaded.',
  fontSize: 'Font size', bold: 'Bold', italic: 'Italic', underline: 'Underline', strike: 'Strikethrough',
  alignment: 'Alignment', direction: 'Direction', auto: 'Auto', rtl: 'Right-to-left', ltr: 'Left-to-right',
  letterSpacing: 'Letter spacing', lineHeight: 'Line spacing', fill: 'Fill', solid: 'Solid', gradient: 'Gradient', none: 'None',
  color: 'Color', from: 'From', to: 'To', angle: 'Angle', outline: 'Outline', outlineColor: 'Outline color', thickness: 'Thickness',
  shadowGlow: 'Shadow & glow', enabled: 'Enabled', blur: 'Blur', offsetX: 'Offset X', offsetY: 'Offset Y',
  textBackground: 'Background box', padding: 'Padding', cornerRadius: 'Corner radius',
  saveStyle: 'Save current style', styleName: 'Style name', myStyle: 'My style', styleSaved: 'Style saved',
  font_systemui: 'System', font_serif: 'Serif',

  addShape: 'Add a shape', shapeHint: 'Select a shape on the canvas to change its colors.', shapeOptions: 'Shape options',
  points: 'Points', innerRadius: 'Inner radius', sides: 'Sides', line: 'Line',
  shape_rect: 'Rectangle', shape_roundrect: 'Rounded', shape_ellipse: 'Ellipse', shape_triangle: 'Triangle', shape_star: 'Star',
  shape_polygon: 'Polygon', shape_heart: 'Heart', shape_arrow: 'Arrow', shape_line: 'Line',

  compare: 'Hold to compare', compareHint: 'Press and hold to see the original',
  group_light: 'Light', group_color: 'Color', group_detail: 'Detail', group_effects: 'Effects',
  adj_exposure: 'Exposure', adj_brightness: 'Brightness', adj_contrast: 'Contrast', adj_highlights: 'Highlights', adj_shadows: 'Shadows',
  adj_whites: 'Whites', adj_blacks: 'Blacks', adj_gamma: 'Gamma', adj_temperature: 'Temperature', adj_tint: 'Tint',
  adj_saturation: 'Saturation', adj_vibrance: 'Vibrance', adj_hue: 'Hue', adj_sharpen: 'Sharpen', adj_clarity: 'Clarity',
  adj_blur: 'Blur', adj_grain: 'Grain', adj_vignette: 'Vignette', adj_fade: 'Fade', adj_grayscale: 'Black & white', adj_sepia: 'Sepia',
  dblclickReset: 'Double-click to reset',

  look_none: 'Original', look_vivid: 'Vivid', look_warm: 'Warm', look_cool: 'Cool', look_vintage: 'Vintage', look_cinematic: 'Cinematic',
  look_film: 'Film', look_bw: 'B&W', look_noir: 'Noir', look_sepia: 'Sepia', look_dramatic: 'Dramatic', look_soft: 'Soft',
  intensity: 'Intensity', looksHint: 'A look sets the adjustment sliders. Fine-tune it any time in Adjust.',

  cropPhoto: 'Crop photo', cropHint: 'Tip: double-tap a photo on the canvas to crop it.', rotateFlip: 'Rotate & flip',
  straighten: 'Straighten', position: 'Position', canvasToLayer: 'Canvas to photo', free: 'Free', original: 'Original',
  swapRatio: 'Swap', fitCanvasToCrop: 'Resize canvas to the cropped photo',

  exportImage: 'Export image', format: 'Format', quality: 'Quality', sizeScale: 'Size', outputSize: 'Output size',
  transparentBgExport: 'Transparent background', dpiMeta: 'DPI (print metadata)', fileName: 'File name',
  download: 'Download', share: 'Share', rendering: 'Rendering full resolution…', ready: 'Ready', exported: 'Image exported',
  exportFailed: 'Export failed.', exportTooLarge: 'This device cannot create an image of {size} px. Choose a smaller size.',
  webpUnsupported: 'This browser cannot encode WebP. Choose PNG or JPEG.', shareUnsupported: 'Sharing files is not supported here.',
  readyToShare: 'Your image is ready.',

  general: 'General', dark: 'Dark', light: 'Light', system: 'System', autosave: 'Autosave',
  exportDefaults: 'Export defaults', defaultDpi: 'Default print DPI', storageOffline: 'Storage & offline',
  projectsSaved: 'Projects saved', offlineCache: 'Offline cache', version: 'Version', backupAll: 'Back up all projects',
  restoreBackup: 'Restore backup', checkUpdates: 'Check for updates', clearCache: 'Clear app cache',
  confirmClearCache: 'Remove the offline app files and reload? Your projects stay saved.',
  swActive: 'Active', swNotActive: 'Not active yet (open the app online once)', files: 'files',
  upToDate: 'You have the latest version.', updateCheckFailed: 'Could not check for updates (offline?).',
  updateAvailable: 'A new version is available.', updateNow: 'Update', offlineReady: 'Ready to work offline.',
  iosNote: 'On iPhone and iPad the browser may clear site data you have not used for a while. Install the app to your Home Screen and back up your projects regularly.',

  gettingStarted: 'Getting started',
  help1: 'Open a photo or choose a size on the home screen.', help2: 'Add text, shapes or more photos from the toolbar.',
  help3: 'Tap a layer to select it; drag to move, use the corner handles to resize and the round handle to rotate.',
  help4: 'Use Adjust and Looks to edit photo colors, and Crop to frame your picture.',
  help5: 'Press Export to save a full-resolution PNG, JPEG or WebP.',
  touchGestures: 'Touch gestures',
  gest1: 'Pinch with two fingers to zoom, drag with two fingers to move around.',
  gest2: 'Put one finger on the selected layer and a second finger anywhere to rotate and resize it.',
  gest3: 'Double-tap text to edit it, double-tap a photo to crop it.', gest4: 'Long-press a layer for more actions.',
  gest5: 'Drag an empty area to move the canvas.',
  shortcuts: 'Keyboard shortcuts', nudge: 'Move 1 px', nudge10: 'Move 10 px', spaceDrag: 'Space + drag', pan: 'Pan',
  toolKeys: 'Select, Text, Shapes, Adjust, Looks, Effects, Stickers, Brush, Erase, Select area, Retouch, Crop', deselect: 'Deselect',
  shiftHint: 'While resizing: free/keep proportions; while rotating: 15° steps', altHint: 'While moving: disable snapping',
  offlineUse: 'Working offline',
  offlineHelp: 'After the first visit the whole app is stored on your device. Install it (Add to Home Screen / Install app) and it opens without internet. Projects are saved in this browser; use “Back up all projects” in Settings to keep a copy.',
};

const ar = {
  appName: 'استوديو الصور برو',
  tagline: 'محرر صور واستوديو تصميم — يعمل بدون إنترنت',
  language: 'اللغة', theme: 'المظهر', help: 'المساعدة', settings: 'الإعدادات', close: 'إغلاق', more: 'المزيد',
  confirm: 'تأكيد', ok: 'موافق', cancel: 'إلغاء', apply: 'تطبيق', done: 'تم', create: 'إنشاء', open: 'فتح',
  rename: 'إعادة تسمية', duplicate: 'تكرار', delete: 'حذف', reset: 'إعادة ضبط', resetAll: 'إعادة ضبط الكل', save: 'حفظ',
  saveAs: 'حفظ باسم…', saved: 'تم الحفظ', saving: 'جارٍ الحفظ…', savedAs: 'تم الحفظ باسم «{name}»', saveFailed: 'تعذّر الحفظ.',
  untitled: 'تصميم بدون عنوان', copySuffix: '(نسخة)',
  openPhoto: 'فتح صورة', openPhotoHint: 'حرّر صورة من جهازك',
  takePhoto: 'التقاط صورة', takePhotoHint: 'استخدم الكاميرا',
  blankDesign: 'مقاس مخصص', blankDesignHint: 'ابدأ تصميمًا فارغًا',
  importProject: 'استيراد مشروع', importProjectHint: 'ملف مشروع ‎.pspro أو نسخة احتياطية',
  startWithSize: 'ابدأ بمقاس', yourProjects: 'مشاريعك',
  noProjects: 'لا توجد مشاريع بعد. افتح صورة أو اختر مقاسًا للبدء — كل شيء يُحفظ على هذا الجهاز.',
  comingNext: 'قريبًا', comingNextHint: 'هذه الاستوديوهات مخطط لها في المراحل القادمة وغير متاحة بعد.',
  notYet: 'غير متاح بعد', rm_effects: 'مكتبة الفلاتر والتأثيرات الفنية', rm_stickers: 'الملصقات والإطارات وعناصر التصميم',
  rm_collage: 'صانع الكولاج', rm_draw: 'استوديو الرسم والتلوين',
  rm_select: 'أدوات التحديد والقص والتنقيح', rm_print: 'استوديو الطباعة (A4، صور الهوية والجواز، PDF)',
  rm_templates: 'قوالب جاهزة', rm_bg: 'استوديو الخلفيات والممحاة',
  storageUsed: 'المساحة المستخدمة', privacyNote: 'صورك لا تغادر هذا الجهاز أبدًا.',
  online: 'متصل', onlineReadyOffline: 'جاهز للعمل دون اتصال', offlineMode: 'وضع عدم الاتصال',
  customSize: 'مقاس مخصص', width: 'العرض', height: 'الارتفاع', pixels: 'المقاس بالبكسل.',
  noImagesFound: 'لم يتم العثور على ملفات صور مدعومة.', opening: 'جارٍ الفتح…',
  imageLoadFailed: 'تعذّر فتح «{name}».', importFailed: 'هذا الملف ليس مشروعًا أو نسخة احتياطية صالحة.',
  importedProjects: 'تم استيراد {n} مشروع.', exportProjectFile: 'تصدير ملف المشروع',
  confirmDeleteProject: 'حذف «{name}»؟ لا يمكن التراجع عن ذلك.', restoredSession: 'تمت استعادة جلستك السابقة',

  preset_square: 'منشور مربع', preset_portrait: 'منشور طولي', preset_story: 'ستوري / حالة', preset_landscape: 'Full HD',
  preset_ytThumb: 'صورة مصغرة يوتيوب', preset_fbCover: 'غلاف فيسبوك', preset_a4: 'A4 (300 DPI)', preset_photo4x6: 'صورة 10×15 سم',
  preset_title: 'عنوان', preset_gold: 'ذهبي', preset_silver: 'فضي', preset_neon: 'نيون', preset_fire: 'ناري',
  preset_outline: 'محدد', preset_label: 'ملصق', preset_luxury: 'فاخر',

  tool_select: 'تحديد', tool_photo: 'صورة', tool_text: 'نص', tool_shapes: 'أشكال', tool_adjust: 'ضبط',
  tool_looks: 'أنماط', tool_crop: 'قص', tool_canvas: 'اللوحة', tool_layers: 'الطبقات',
  properties: 'الخصائص', layers: 'الطبقات', export: 'تصدير', undo: 'تراجع', redo: 'إعادة', home: 'الرئيسية',
  zoomIn: 'تكبير', zoomOut: 'تصغير', fitView: 'ملاءمة الشاشة', zoom: 'التكبير', dropImages: 'أفلت الصور لإضافتها',
  renameProject: 'إعادة تسمية المشروع', renameLayer: 'إعادة تسمية الطبقة', dragToReorder: 'اسحب لإعادة الترتيب', noLayers: 'لا توجد طبقات بعد',

  design: 'التصميم', size: 'المقاس', transparentBg: 'خلفية شفافة', backgroundColor: 'لون الخلفية',
  canvas: 'اللوحة', canvasSize: 'مقاس اللوحة', resizeImage: 'تغيير حجم التصميم', rotateLeft: 'تدوير لليسار', rotateRight: 'تدوير لليمين',
  flipH: 'قلب أفقي', flipV: 'قلب عمودي', sizePresets: 'مقاسات جاهزة', sizePresetsHelp: 'يغيّر مقاس اللوحة مع بقاء أحجام الطبقات.',
  designHint: 'اضغط على طبقة لتعديلها. استخدم شريط الأدوات لإضافة صور ونصوص وأشكال. استخدم إصبعين أو عجلة الفأرة للتكبير.',
  canvasSizeHelp: 'يضيف مساحة حول التصميم أو يقتطع منها دون تغيير الحجم.',
  resizeHelp: 'يغيّر حجم التصميم بالكامل مع جميع الطبقات.', keepAspect: 'الحفاظ على النسبة', anchor: 'نقطة الارتكاز',

  adjust: 'ضبط', looks: 'أنماط', crop: 'قص', editText: 'تعديل النص', shapeStyle: 'نمط الشكل',
  layerLocked: 'هذه الطبقة مقفلة.', unlock: 'فتح القفل', lock: 'قفل', hide: 'إخفاء', show: 'إظهار',
  transform: 'الموضع والحجم', fontSizeShort: 'الحجم', wShort: 'ع', hShort: 'ط', rotation: 'الدوران',
  fitCanvas: 'احتواء داخل اللوحة', fillCanvas: 'ملء اللوحة', alignLeft: 'محاذاة لليسار', alignHCenter: 'توسيط', alignRight: 'محاذاة لليمين',
  alignTop: 'محاذاة للأعلى', alignVCenter: 'المنتصف', alignBottom: 'محاذاة للأسفل',
  appearance: 'المظهر', opacity: 'الشفافية', blendMode: 'وضع الدمج', arrange: 'الترتيب',
  bringFront: 'إحضار للأمام', bringForward: 'تقديم خطوة', sendBackward: 'إرجاع خطوة', sendBack: 'إرسال للخلف',
  type_image: 'صورة', type_text: 'نص', type_shape: 'شكل',

  selectImageFirst: 'حدّد طبقة صورة لاستخدام هذه الأداة.', noImageYet: 'أضف صورة أولًا.',
  selectTopImage: 'تحديد الصورة', addPhoto: 'إضافة صورة', selectTextFirst: 'حدّد طبقة نص أو أضف نصًا جديدًا.', addText: 'إضافة نص',
  defaultText: 'اكتب هنا',

  text: 'النص', addAnotherText: 'إضافة نص آخر', textStyles: 'الأنماط', font: 'الخط', importFont: 'استيراد خط (TTF، OTF، WOFF)',
  fontImported: 'تمت إضافة الخط «{name}».', fontImportFailed: 'تعذّر تحميل ملف الخط.',
  fontSize: 'حجم الخط', bold: 'عريض', italic: 'مائل', underline: 'تسطير', strike: 'يتوسطه خط',
  alignment: 'المحاذاة', direction: 'الاتجاه', auto: 'تلقائي', rtl: 'من اليمين لليسار', ltr: 'من اليسار لليمين',
  letterSpacing: 'تباعد الأحرف', lineHeight: 'تباعد الأسطر', fill: 'التعبئة', solid: 'لون واحد', gradient: 'تدرّج', none: 'بدون',
  color: 'اللون', from: 'من', to: 'إلى', angle: 'الزاوية', outline: 'الحد الخارجي', outlineColor: 'لون الحد', thickness: 'السُمك',
  shadowGlow: 'الظل والتوهج', enabled: 'مفعّل', blur: 'التمويه', offsetX: 'إزاحة أفقية', offsetY: 'إزاحة عمودية',
  textBackground: 'خلفية النص', padding: 'الحشوة', cornerRadius: 'استدارة الزوايا',
  saveStyle: 'حفظ النمط الحالي', styleName: 'اسم النمط', myStyle: 'نمطي', styleSaved: 'تم حفظ النمط',
  font_systemui: 'خط النظام', font_serif: 'خط مذيّل',

  addShape: 'إضافة شكل', shapeHint: 'حدّد شكلًا على اللوحة لتغيير ألوانه.', shapeOptions: 'خيارات الشكل',
  points: 'الرؤوس', innerRadius: 'نصف القطر الداخلي', sides: 'الأضلاع', line: 'الخط',
  shape_rect: 'مستطيل', shape_roundrect: 'مستدير الزوايا', shape_ellipse: 'بيضاوي', shape_triangle: 'مثلث', shape_star: 'نجمة',
  shape_polygon: 'مضلع', shape_heart: 'قلب', shape_arrow: 'سهم', shape_line: 'خط',

  compare: 'اضغط مطولًا للمقارنة', compareHint: 'اضغط مطولًا لرؤية الصورة الأصلية',
  group_light: 'الإضاءة', group_color: 'الألوان', group_detail: 'التفاصيل', group_effects: 'التأثيرات',
  adj_exposure: 'التعريض', adj_brightness: 'السطوع', adj_contrast: 'التباين', adj_highlights: 'الإضاءات', adj_shadows: 'الظلال',
  adj_whites: 'الأبيض', adj_blacks: 'الأسود', adj_gamma: 'غاما', adj_temperature: 'الحرارة', adj_tint: 'الصبغة',
  adj_saturation: 'التشبع', adj_vibrance: 'الحيوية', adj_hue: 'تدرج اللون', adj_sharpen: 'الحدة', adj_clarity: 'الوضوح',
  adj_blur: 'التمويه', adj_grain: 'الحبيبات', adj_vignette: 'التظليل الجانبي', adj_fade: 'البهتان', adj_grayscale: 'أبيض وأسود', adj_sepia: 'بني قديم',
  dblclickReset: 'انقر مرتين لإعادة الضبط',

  look_none: 'الأصلي', look_vivid: 'زاهٍ', look_warm: 'دافئ', look_cool: 'بارد', look_vintage: 'كلاسيكي', look_cinematic: 'سينمائي',
  look_film: 'فيلم', look_bw: 'أبيض وأسود', look_noir: 'نوار', look_sepia: 'بني قديم', look_dramatic: 'درامي', look_soft: 'ناعم',
  intensity: 'الشدة', looksHint: 'النمط يضبط أشرطة التعديل، ويمكنك تحسينه في أي وقت من «ضبط».',

  cropPhoto: 'قص الصورة', cropHint: 'تلميح: انقر مرتين على صورة في اللوحة لقصها.', rotateFlip: 'التدوير والقلب',
  straighten: 'تسوية الميلان', position: 'الموضع', canvasToLayer: 'اللوحة بحجم الصورة', free: 'حر', original: 'الأصلية',
  swapRatio: 'تبديل', fitCanvasToCrop: 'جعل اللوحة بمقاس الصورة المقصوصة',

  exportImage: 'تصدير الصورة', format: 'الصيغة', quality: 'الجودة', sizeScale: 'الحجم', outputSize: 'مقاس الناتج',
  transparentBgExport: 'خلفية شفافة', dpiMeta: 'الدقة DPI (بيانات الطباعة)', fileName: 'اسم الملف',
  download: 'تنزيل', share: 'مشاركة', rendering: 'جارٍ التصيير بالدقة الكاملة…', ready: 'جاهز', exported: 'تم تصدير الصورة',
  exportFailed: 'فشل التصدير.', exportTooLarge: 'لا يستطيع هذا الجهاز إنشاء صورة بمقاس {size} بكسل. اختر حجمًا أصغر.',
  webpUnsupported: 'هذا المتصفح لا يدعم ترميز WebP. اختر PNG أو JPEG.', shareUnsupported: 'مشاركة الملفات غير مدعومة هنا.',
  readyToShare: 'صورتك جاهزة.',

  general: 'عام', dark: 'داكن', light: 'فاتح', system: 'حسب النظام', autosave: 'الحفظ التلقائي',
  exportDefaults: 'إعدادات التصدير الافتراضية', defaultDpi: 'دقة الطباعة الافتراضية', storageOffline: 'التخزين والعمل دون اتصال',
  projectsSaved: 'المشاريع المحفوظة', offlineCache: 'ذاكرة العمل دون اتصال', version: 'الإصدار', backupAll: 'نسخ احتياطي لكل المشاريع',
  restoreBackup: 'استعادة نسخة احتياطية', checkUpdates: 'البحث عن تحديثات', clearCache: 'مسح ذاكرة التطبيق',
  confirmClearCache: 'حذف ملفات التطبيق المخزنة وإعادة التحميل؟ ستبقى مشاريعك محفوظة.',
  swActive: 'مفعّل', swNotActive: 'غير مفعّل بعد (افتح التطبيق مرة مع الإنترنت)', files: 'ملفًا',
  upToDate: 'لديك أحدث إصدار.', updateCheckFailed: 'تعذّر البحث عن تحديثات (لا يوجد اتصال؟).',
  updateAvailable: 'يتوفر إصدار جديد.', updateNow: 'تحديث', offlineReady: 'التطبيق جاهز للعمل دون اتصال.',
  iosNote: 'في آيفون وآيباد قد يحذف المتصفح بيانات المواقع غير المستخدمة لفترة. ثبّت التطبيق على الشاشة الرئيسية واحفظ نسخة احتياطية من مشاريعك بانتظام.',

  gettingStarted: 'البداية',
  help1: 'افتح صورة أو اختر مقاسًا من الشاشة الرئيسية.', help2: 'أضف نصوصًا أو أشكالًا أو صورًا أخرى من شريط الأدوات.',
  help3: 'اضغط على طبقة لتحديدها؛ اسحبها لتحريكها، واستخدم مقابض الزوايا لتغيير الحجم والمقبض الدائري للتدوير.',
  help4: 'استخدم «ضبط» و«أنماط» لتعديل ألوان الصورة، و«قص» لتأطيرها.',
  help5: 'اضغط «تصدير» لحفظ صورة PNG أو JPEG أو WebP بالدقة الكاملة.',
  touchGestures: 'إيماءات اللمس',
  gest1: 'باعد أو قرّب إصبعين للتكبير، واسحب بإصبعين للتنقل.',
  gest2: 'ضع إصبعًا على الطبقة المحددة وإصبعًا ثانيًا في أي مكان لتدويرها وتغيير حجمها.',
  gest3: 'انقر مرتين على النص لتعديله، ومرتين على الصورة لقصها.', gest4: 'اضغط مطولًا على طبقة لمزيد من الإجراءات.',
  gest5: 'اسحب منطقة فارغة لتحريك اللوحة.',
  shortcuts: 'اختصارات لوحة المفاتيح', nudge: 'تحريك 1 بكسل', nudge10: 'تحريك 10 بكسل', spaceDrag: 'مسافة + سحب', pan: 'تحريك العرض',
  toolKeys: 'تحديد، نص، أشكال، ضبط، أنماط، تأثيرات، ملصقات، فرشاة، ممحاة، تحديد منطقة، تنقيح، قص', deselect: 'إلغاء التحديد',
  shiftHint: 'عند تغيير الحجم: حر/حفظ النسبة؛ عند التدوير: خطوات 15°', altHint: 'عند التحريك: إيقاف الالتقاط',
  offlineUse: 'العمل دون اتصال',
  offlineHelp: 'بعد الزيارة الأولى يُحفظ التطبيق كاملًا على جهازك. ثبّته (إضافة إلى الشاشة الرئيسية / تثبيت التطبيق) ليفتح دون إنترنت. تُحفظ المشاريع في هذا المتصفح؛ استخدم «نسخ احتياطي لكل المشاريع» من الإعدادات للاحتفاظ بنسخة.',
};

const BLEND_NAMES = {
  en: { 'source-over': 'Normal', multiply: 'Multiply', screen: 'Screen', overlay: 'Overlay', darken: 'Darken', lighten: 'Lighten', 'color-dodge': 'Color dodge', 'color-burn': 'Color burn', 'hard-light': 'Hard light', 'soft-light': 'Soft light', difference: 'Difference', exclusion: 'Exclusion', hue: 'Hue', saturation: 'Saturation', color: 'Color', luminosity: 'Luminosity', lighter: 'Add (lighter)' },
  ar: { 'source-over': 'عادي', multiply: 'ضرب', screen: 'تفتيح الشاشة', overlay: 'تراكب', darken: 'تغميق', lighten: 'تفتيح', 'color-dodge': 'مراوغة اللون', 'color-burn': 'حرق اللون', 'hard-light': 'ضوء قوي', 'soft-light': 'ضوء ناعم', difference: 'الفرق', exclusion: 'استبعاد', hue: 'تدرج اللون', saturation: 'التشبع', color: 'اللون', luminosity: 'الإضاءة', lighter: 'إضافة' },
};

Object.assign(en, en2, en3, en4);
Object.assign(ar, ar2, ar3, ar4);
const dicts = { en, ar };
let lang = 'en';

export function setLang(l) {
  lang = dicts[l] ? l : 'en';
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  applyStaticTranslations();
}

export function getLang() { return lang; }

export function t(key, vars) {
  let s;
  if (key.startsWith('blend_')) s = BLEND_NAMES[lang][key.slice(6)] || BLEND_NAMES.en[key.slice(6)];
  s = s ?? dicts[lang][key] ?? en[key] ?? key;
  if (vars) s = s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? ''));
  return s;
}

/** Translate elements marked with data-i18n / data-i18n-title / data-i18n-aria. */
export function applyStaticTranslations(root = document) {
  root.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  root.querySelectorAll('[data-i18n-title]').forEach((el) => {
    el.title = t(el.dataset.i18nTitle);
    el.setAttribute('aria-label', t(el.dataset.i18nTitle));
  });
  document.title = t('appName');
}
