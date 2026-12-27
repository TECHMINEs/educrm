/**
 * "I want to apply", "admission kaise hoga", "seats available?": the message a college waits for. It is known by rule and not by likeness,
 * because "admission" and "form" stand in questions about fees, papers and dates too. Whoever reads those better goes first.
 */
const w = (x: string) => new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])(?:${x})(?![\\p{L}\\p{M}\\p{N}])`, 'iu')
const thing = w(
    'admissions?|admision|addmission|apply|applying|application|enrol(?:l|ling|ment)?|registration|register|form|seats?|join|joining|एडमिशन|दाखिला|दाख़िला|दाखिले|दाख़िले|प्रवेश|आवेदन|अप्लाई|फॉर्म|फ़ॉर्म|सीट|सीटें|रजिस्ट्रेशन',
  ),
  wish = w(
    String.raw`want|wants|wish|like to|interested|ready|planning|looking for|need|start|help|how|where|what (?:should|do|to)|what next|next step|process|procedure|steps?|details?|info(?:rmation)?|link|send|share|open|available|left|vacant|full|possible|get|take|taking|submit|chah\w+|chaiye|lena|leni|lene|lunga|lungi|karna|karni|karwana|karana|karane|karu|kar do|kara do|kaise|kese|kahan|kaha|bhar\w*|mil\w*|bach\w*|khali|chalu|ho raha|process|batao|bataiye|bhejo|चाह\p{M}*\p{L}*\p{M}*|चाहिए|लेना|लेनी|करना|करवाना|कराना|कैसे|कहाँ|कहां|भर\p{M}*\p{L}*\p{M}*|मिल\p{M}*\p{L}*\p{M}*|खाली|बची|चालू|प्रक्रिया|जानकारी|भेज\p{M}*\p{L}*\p{M}*`,
  ),
  /** Interested in something of ours, without the word "admission". */
  keen = w(
    String.raw`(?:i am |i'm |im |very |really |much )+interested|interested in|interest hai|interested (?:hu|hoon|hun|hai)|(?:padhna|parhna) (?:hai|chah\w+)|पढ़ना (?:है|चाह\p{M}*\p{L}*\p{M}*)`,
  ),
  short = /^\W*(?:apply|admissions?|admission (?:open|details?)|seats?(?: available)?|एडमिशन|दाखिला)\W*$/iu,
  against = w(
    String.raw`video|meeting|zoom|complaint|shikayat|filled|submitted|bhar diya|bhar di|sent|paid|not|no|never|nah?i+n?|nhi|don'?t|dont|cancel|withdraw|already|taken|elsewhere|another|other college|dusr\w+|kahin aur|kahi aur|le liya|le li|ho gaya|ho gayi|done|joined|नहीं|नही|मत|भर दिया|शिकायत|ले लिया|हो गया|दूसरे|कहीं और`,
  )
export const wantsToApply = (text: string) =>
  text.length < 400 &&
  !against.test(text) &&
  (short.test(text) || keen.test(text) || (thing.test(text) && wish.test(text)))
