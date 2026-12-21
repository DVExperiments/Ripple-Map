/* Ripple Map: Aotearoa lens ("Te Tiriti & place").
   DRAFT FOR REVIEW by the programme team and a cultural advisor before wide use.
   Every element is written as a question to investigate, not as a claim about any
   iwi, hapū or organisation's position. Links are "influences" or "affects" only,
   so they never drive the automatic ripple trace.
   To remove the lens entirely, delete this file's <script> tag from index.html.
   To edit it, change the text below; ids must stay unique within a map. */
window.RIPPLE_AOTEAROA = {
  category: {
    title: 'Te Tiriti & place',
    color: '#e6c79c',
    hint: 'Te Tiriti o Waitangi, Māori rights and interests, and the place a system sits in. A draft lens written as questions: check it with your teaching team.'
  },
  nodes: {
    tiriti: {title: 'Te Tiriti obligations', description: 'Te Tiriti o Waitangi is a founding agreement between Māori and the Crown. Many public bodies are expected to give effect to it, often described through partnership, participation and protection. To investigate: how are Māori involved in decisions about this system, not only as users of it?'},
    datasov: {title: 'Māori data sovereignty', description: 'Te Mana Raraunga, the Māori Data Sovereignty Network, argues that data about Māori people, communities, language and taonga should be subject to Māori governance. To investigate: whose data flows through this system, and who decides how it is collected, stored and used?'},
    manawhenua: {title: 'Mana whenua', description: 'Iwi and hapū hold customary authority in their own rohe (areas). To investigate: where would this infrastructure physically sit, and how would the mana whenua of that place be part of decisions about its land, water and resources? Find out locally rather than assuming.'},
    reo: {title: 'Te reo Māori', description: 'Language technology often works less well for languages with less digital text, and Māori organisations have raised questions about who controls te reo Māori data. To investigate: how well does this handle te reo Māori, and whose language data made that possible?'},
    equity: {title: 'Māori health equity', description: 'Health data in Aotearoa shows persistent differences in access and outcomes for Māori. To investigate: could this narrow those gaps (less travel, more flexible times) or widen them (connectivity, cost, trust)?'},
    safety: {title: 'Cultural safety', description: 'A concept developed in Aotearoa nursing education: whether care is safe is judged by the person receiving it. To investigate: what would make this service culturally safe, and who gets to decide?'},
    names: {title: 'Te reo Māori place names', description: 'Many places in Aotearoa have Māori names, and some have official dual names. To investigate: which names does this show and pronounce, where do they come from, and who decides?'}
  },
  // For each map: which elements to add, and how they connect to the existing ones.
  maps: {
    'ai-assistant': [
      ['datasov', [['training', 'influences', 'Who may use Māori data and language in training is a governance question, not only a technical one.']]],
      ['reo', [['model', 'influences', 'What the model learned from shapes how well it handles te reo Māori.'], ['users', 'affects', 'Māori speakers may get a weaker or misleading service.']]],
      ['manawhenua', [['centre', 'influences', 'Data centres need land, power and often water in a particular rohe.']]],
      ['tiriti', [['policy', 'influences', 'Public rules and procurement can carry Te Tiriti expectations.']]]
    ],
    'ev-network': [
      ['manawhenua', [['sites', 'influences', 'Charger sites sit on land in someone\u2019s rohe.'], ['land', 'influences', 'Decisions about land use can involve mana whenua.']]],
      ['tiriti', [['prices', 'influences', 'Public investment decisions can carry Te Tiriti expectations about who benefits.']]]
    ],
    'urban-water': [
      ['manawhenua', [['catchment', 'influences', 'Catchments and rivers sit within the rohe of particular iwi and hapū.'], ['consent', 'influences', 'Water allocation decisions can involve mana whenua.']]],
      ['tiriti', [['standards', 'influences', 'Water governance in Aotearoa has been shaped by Te Tiriti debates; investigate the current settings.'], ['trust', 'affects', 'How decisions are made affects whose trust the system earns.']]]
    ],
    'tap-pay': [
      ['datasov', [['balance', 'influences', 'Transaction data reveals a lot about people and communities.']]],
      ['tiriti', [['consumer', 'influences', 'Who consumer protections are designed around is a choice worth questioning.']]]
    ],
    'telehealth': [
      ['equity', [['patients', 'affects', 'Remote care could change access for Māori patients and wh\u0101nau, for better or worse.']]],
      ['safety', [['clinicians', 'influences', 'Cultural safety is part of how clinicians practise, on screen as well as in person.'], ['trust', 'affects', 'Feeling culturally safe affects trust in remote care.']]],
      ['datasov', [['records', 'influences', 'Health records are some of the most sensitive data about people and communities.']]],
      ['tiriti', [['funding', 'influences', 'Health funding and design decisions can carry Te Tiriti obligations.']]]
    ],
    'solar-microgrid': [
      ['manawhenua', [['land', 'influences', 'Solar arrays need land in a particular rohe.'], ['community', 'influences', 'Who sits in community governance, and on whose terms, matters.']]],
      ['tiriti', [['equity', 'influences', 'Fair access rules can be designed with or without Te Tiriti in mind.']]]
    ],
    'satellite-navigation': [
      ['names', [['maps', 'influences', 'Place data decides which names appear and how they are spoken.'], ['users', 'affects', 'Names shape how people understand and relate to a place.']]],
      ['datasov', [['privacy', 'influences', 'Location data can reveal patterns about whole communities, not only individuals.']]]
    ]
  }
};
