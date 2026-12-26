/**
 * The notice that a student reads before sending anything (Act, section 5; Rules, rule 3): what is asked for, why, who sees it, how long it stays,
 * and how to stop it. It has to be understood without anything else around it. `version` is kept with every permission, so that the college can prove which words were read.
 */
export const version = 2
export type About = { college: string; contact: string }
export type Notice = { title: string; points: [string, string][]; board: string }
export function noticeOf(lang: 'en' | 'hi', a: About): Notice {
  const ask = a.contact || (lang === 'hi' ? 'कार्यालय' : 'the office')
  return lang === 'hi'
    ? {
        title: 'आपकी जानकारी का क्या होता है',
        points: [
          [
            'क्या',
            'नाम, फ़ोन, ईमेल, शहर, कोर्स, भाषा, आप 18 से कम हैं या नहीं, और जो आप लिखते या भेजते हैं। 18 से कम हों तो माता या पिता का फ़ोन।',
          ],
          ['क्यों', 'सिर्फ़ दाख़िले के बारे में आपको जवाब देने के लिए। न विज्ञापन, न किसी को बेचना।'],
          [
            'कौन',
            `${a.college || 'कॉलेज'} के काउंसलर, सिर्फ़ कार्यालय में। WhatsApp, फ़ोन और ईमेल कंपनियाँ वही संदेश पहुँचाती हैं जो आप उनसे भेजते हैं।`,
          ],
          ['कब तक', 'आख़िरी संपर्क के एक साल बाद मिटा दी जाती है, अगर आप यहाँ पढ़ने नहीं आते।'],
          [
            'आपका हक़',
            'कभी भी STOP लिखें। अपनी जानकारी की कॉपी, सुधार या मिटाना माँगें, या किसी को अपनी ओर से चुनें, इसी पन्ने पर या लिखकर।',
          ],
        ],
        board: `सवाल या शिकायत: ${ask}। जवाब 90 दिन के अंदर। उसके बाद आप भारत के डेटा संरक्षण बोर्ड से शिकायत कर सकते हैं।`,
      }
    : {
        title: 'What happens with your data',
        points: [
          [
            'What',
            'Your name, phone, email, city, course, language, whether you are under 18, and what you write or send. Under 18, also a parent’s phone.',
          ],
          ['Why', 'Only to answer you about admission. No advertising, and it is never sold.'],
          [
            'Who',
            `Counsellors of ${a.college || 'the college'}, only inside the office. WhatsApp, phone and email companies carry the messages that you send through them.`,
          ],
          ['How long', 'Until one year after our last contact. Longer only if you become a student here.'],
          [
            'Your rights',
            'Write STOP any time. Ask for a copy, a correction or deletion, or name somebody who acts for you, on this page or in writing.',
          ],
        ],
        board: `Questions or a complaint: ${ask}. You get an answer within 90 days. After that you can complain to the Data Protection Board of India.`,
      }
}
/** What everybody affected is told after a breach (rule 7): what happened, what it can mean, what was done, what to do, whom to ask. */
export function breachLetter(
  hindi: boolean,
  a: About,
  b: { when: string; what: string; means: string; done: string },
): string {
  return hindi
    ? `${a.college}: आपकी जानकारी के बारे में ज़रूरी सूचना।\nक्या हुआ (${b.when}): ${b.what}\nइसका असर: ${b.means}\nहमने क्या किया: ${b.done}\nआप क्या करें: पैसे, OTP या पासवर्ड माँगने वाले कॉल या संदेश पर भरोसा न करें, चाहे वे हमारा नाम लें।\nसवाल: ${a.contact}`
    : `${a.college}: important news about your data.\nWhat happened (${b.when}): ${b.what}\nWhat it can mean for you: ${b.means}\nWhat we did: ${b.done}\nWhat you can do: trust no call or message that asks for money, an OTP or a password, also if it names us.\nQuestions: ${a.contact}`
}
