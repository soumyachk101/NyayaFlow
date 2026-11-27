/**
 * [INPUT]: Uses the statutory alternatives recorded in data/legal/catalog.json.
 * [OUTPUT]: Exposes the factual questions a person can confirm for one dated incident.
 * [POS]: Review forms and the matcher share element IDs across case revisions.
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */
export const LEGAL_REVIEW_QUESTIONS = [
  { elementId: "false_public_office", topic: "personation", question: "What indicated that the person knowingly claimed a particular public office they did not hold, or falsely posed as its holder?" },
  { elementId: "act_under_office", topic: "personation", question: "What did the person do or try to do while claiming to exercise that office’s authority?" },
  { elementId: "fear_of_injury", topic: "extortion", question: "Did the person deliberately cause fear of injury to you or someone else?" },
  { elementId: "attempted_fear", topic: "extortion", question: "Did the person try to make you fear injury to yourself or someone else?" },
  { elementId: "extortion_purpose", topic: "extortion", question: "What showed that the person used that fear to try to obtain money, property or a valuable security dishonestly?" },
  { elementId: "fear_induced_delivery", topic: "extortion", question: "Did you actually hand over property, money or a valuable security because the person dishonestly induced you through that fear?" },
  { elementId: "deceived", topic: "cheating", question: "What false representation or dishonest concealment did you believe at the time?" },
  { elementId: "induced_delivery", topic: "cheating", question: "Did that deception dishonestly induce you to actually deliver property to someone?" },
  { elementId: "induced_retention", topic: "cheating", question: "Did that deception fraudulently or dishonestly induce you to let someone keep property?" },
  { elementId: "induced_harmful_act", topic: "cheating", question: "Did the deception intentionally induce an act or omission you otherwise would have avoided, causing or likely to cause you harm to body, mind, reputation or property?" },
  { elementId: "personation", topic: "personation", question: "What indicated that the person deceived you by assuming or substituting another identity?" },
  { elementId: "device_used", topic: "personation", question: "Was that deception by assumed identity carried out using a phone, computer or other communication device?" },
  { elementId: "threat_of_injury", topic: "intimidation", question: "Was there a threat to your person, reputation or property, or to the person or reputation of someone you cared about?" },
  { elementId: "alarm_intent", topic: "intimidation", question: "What suggested the threat was intended to cause you alarm?" },
  { elementId: "compulsion_intent", topic: "intimidation", question: "Was the threat intended to make you do something you had no legal duty to do, or give up something you had a right to do, to avoid the threatened injury?" },
  { elementId: "other_identifier_used", topic: "identity theft", question: "What showed someone actually used another person’s password, electronic signature or unique identification feature? Omit the credential itself." },
  { elementId: "dishonest_identifier_use", topic: "identity theft", question: "What indicated that use of the identification feature was dishonest or fraudulent?" },
  { elementId: "aggrieved_relationship", topic: "domestic violence", question: "Does the report concern a woman who shares or previously shared a household with the other person through family, marriage, a marriage-like relationship, adoption or a joint family?" },
  { elementId: "domestic_abuse_conduct", topic: "domestic violence", question: "What conduct in that relationship caused or threatened physical, sexual, verbal, emotional or economic abuse, or harmed or endangered her?" },
  { elementId: "outside_former_jk", topic: "domestic violence", question: "For an incident before 31 October 2019, can you confirm it occurred outside the former State of Jammu and Kashmir?" },
  { elementId: "application_requested", topic: "domestic violence", question: "Does she, a Protection Officer or someone acting for her want information about applying to a Magistrate?" },
  { elementId: "protection_requested", topic: "domestic violence", question: "Does she want information about seeking protection from this conduct?" },
  { elementId: "residence_requested", topic: "domestic violence", question: "Does she want information about residence relief in connection with the shared household?" },
  { elementId: "monetary_requested", topic: "domestic violence", question: "Does she want information about monetary relief for expenses or losses resulting from this conduct?" },
  { elementId: "interim_requested", topic: "domestic violence", question: "Does she want information about interim relief in proceedings under the Act?" },
  { elementId: "ex_parte_requested", topic: "domestic violence", question: "Does she want information about asking the Magistrate to consider relief on her affidavit before hearing the other party?" },
] as const;

export type LegalReviewQuestion = typeof LEGAL_REVIEW_QUESTIONS[number];
export type LegalElementId = LegalReviewQuestion["elementId"];
