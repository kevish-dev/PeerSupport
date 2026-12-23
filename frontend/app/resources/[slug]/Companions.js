const essays = {
  "review-a-cat-mock": {
    lead: "At the end of a mock, draw a line down a sheet of paper. On the left, put a question you got wrong. On the right, put one you got right but spent far too long solving. Cover the score. Which question would you most like to see again?",
    heading: "Replay the decision",
    story: "Imagine a ratios problem that took four minutes. You knew the method, but halfway through the arithmetic you changed units. A second problem took thirty seconds because you guessed. A scorecard might reward the guess. Your review needs to catch both.",
    chart: "Where did the attempt go off course?",
    steps: [["Concept", "Couldn’t start", "Rebuild the rule with a worked example."], ["Execution", "Lost the units", "Write the unit beside each intermediate value."], ["Selection", "Stayed too long", "Identify the first cue to leave."]],
    close: "Give the fix a test",
    action: "Before opening the solution, try the question again without a timer. Mark the first line where your reasoning changes. If you still cannot begin, the gap is probably in the concept. If the solution comes easily, look at the choices you made under pressure.",
    end: "For your next mock, choose one behaviour you can observe. Try writing ‘leave when I’ve read the set twice without finding a starting point’ at the top of your scratch sheet. Afterwards, count how often you noticed that moment. That gives you something useful to compare even when the papers vary in difficulty.",
  },
  "why-an-mba": {
    lead: "‘I want to develop leadership skills’ is a hard answer to follow. Where did you first notice the gap? Who else was in the room? What decision were you trying to make?",
    heading: "Find a moment of friction",
    story: "Consider an engineer who helped a team speed up deliveries. The technical change worked, yet customers kept leaving. In a meeting, someone asked which customers were leaving and what it would cost to retain them. The engineer could explain the system in detail but had never worked through that trade-off.",
    chart: "An answer in three moves",
    steps: [["Then", "Delivery improved", "I measured the speed of the system."], ["Now", "Customers still left", "I need to connect behaviour to cost."], ["Next", "A product role", "I want practice making pricing decisions."]],
    close: "Make room for a follow-up",
    action: "The next question might be ‘Why can’t you learn that on the job?’ Take it seriously. Describe what you’ve tried already, what it taught you and where you ran out of opportunities. A student can use the same approach with an internship or a college project.",
    end: "Read the programme handbook before naming a course. Pick one assignment or project you could use to revisit that original decision. Practise with a friend who interrupts halfway through. If you can return to the example without restarting your script, you know the story well enough.",
  },
  "shortlisting-business-schools": {
    lead: "Suppose every school on your list offered you a place tomorrow. Which offers would you decline immediately? The reasons are a good starting point for deciding where to apply.",
    heading: "Write down the deal-breakers",
    story: "A candidate who needs to stay near family and another who hopes to move into operations might start with the same ranking and finish with entirely different lists. Give each constraint a concrete test. ‘Close to home’ could mean being able to reach home by train in a day.",
    chart: "A shortlist with an evidence trail",
    steps: [["Check", "Can I apply?", "Read this cycle’s eligibility policy."], ["Compare", "Would I attend?", "Check costs, teaching and roles."], ["Investigate", "What is missing?", "Ask for one specific example."]],
    close: "Leave a column for uncertainty",
    action: "Make a row for each school. Beside every important claim, add the source and the year. When a placement report groups several roles together, leave the individual role blank. You can now ask a student a much better question about the work graduates actually do.",
    end: "Revisit the list with a friend. Give them two minutes to argue against your first choice using your own notes. If their argument turns on an unanswered question, that is the next thing to research. Keep the evidence sheet for offer season, when it can be difficult to remember what mattered before the calls arrived.",
  },
  "writing-your-sop": {
    lead: "‘I have always been resourceful.’ Try deleting that sentence. What would a reader have to see to reach the same conclusion on their own?",
    heading: "Zoom in on one choice",
    story: "Imagine a campus book drive. The organisers expected students to bring books to a collection desk. Almost nobody came. One volunteer noticed that students were carrying bags of books home at the end of term and arranged collections outside the hostels the evening before departure.",
    chart: "From an adjective to an example",
    steps: [["Observe", "The desk was empty", "What did you see?"], ["Act", "Move the collection", "What did you personally change?"], ["Reflect", "Timing mattered", "What would you do differently now?"]],
    close: "Keep the scale honest",
    action: "The volunteer can write about noticing a pattern and testing an idea without claiming to have transformed the entire campaign. If you know what happened afterwards, include it. If you lack a reliable number, explain what you observed and what remains uncertain.",
    end: "Underline the verbs in your draft. Circle the actions that belong to your team and put a box around your own contribution. Then read the school’s prompt again. Keep this scene only if the lesson helps answer that particular question. Sometimes your best anecdote belongs in a different application.",
  },
  "campus-conversations": {
    lead: "‘How is campus life?’ often produces a cheerful answer and very little detail. Try asking a second-year student to walk you through last Tuesday, from breakfast to the last thing they did before sleeping.",
    heading: "Listen for the gaps between classes",
    story: "A student might mention an early lecture, a case discussion at lunch and a club meeting that ran late. Ask which of those commitments they chose. A crowded timetable feels very different when you know how much of it you can shape.",
    chart: "Three windows into a weekday",
    steps: [["Morning", "Class preparation", "What did you read the night before?"], ["Afternoon", "Group work", "How did your team divide the task?"], ["Evening", "Time off", "What could you skip on a busy day?"]],
    close: "Ask for a second Tuesday",
    action: "Find someone with different priorities. A student organising a festival and one preparing for a career switch might inhabit the same campus in very different ways. Ask both what changed during recruitment and which parts of their routine survived.",
    end: "When the conversation ends, write down one thing you would enjoy and one thing you would find difficult. Separate programme requirements from habits and preferences. If the biggest concern is a requirement, check the handbook. If it is a habit, ask how another student handles it. This small distinction can change the questions you take into your next campus visit.",
  },
};

export default function Companion({ slug }) {
  const essay = essays[slug];
  return <>
    <p className="standfirst">{essay.lead}</p>
    <h2>{essay.heading}</h2>
    <p>{essay.story}</p>
    <figure className="visual">
      <figcaption><h3>{essay.chart}</h3></figcaption>
      <ol className="journey-grid">
        {essay.steps.map(([label, example, question], index) => (
          <li key={label} className="journey-card">
            <div className="num">0{index + 1} / {label}</div>
            <b>{example}</b><span>{question}</span>
          </li>
        ))}
      </ol>
    </figure>
    <h2>{essay.close}</h2>
    <p>{essay.action}</p>
    <p>{essay.end}</p>
  </>;
}
