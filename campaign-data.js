// Each site has four authored restoration exercises. Loadouts are used once,
// when the mission starts. Subsequent rounds use the ordinary dealer.
const use = (item) => ({
  kind: "use",
  item,
  text: "Use " + item + " at least once.",
});
const route = (target, count) => ({
  kind: "route",
  target,
  count,
  text:
    "Route " +
    count +
    (count === 1 ? " pulse" : " pulses") +
    " to the " +
    (target === 0 ? "local" : "rival") +
    " grid.",
});
const power = (min) => ({
  kind: "power",
  min,
  text: "Finish with at least " + min + " power.",
});
const limit = (max) => ({
  kind: "limit",
  max,
  text: "Use at most " + max + " items.",
});
const variety = (min) => ({
  kind: "variety",
  min,
  text: "Use at least " + min + " different items.",
});
const pair = (first, second) => ({
  kind: "pair",
  items: [first, second],
  text: "Use " + first + " and " + second + " on the same turn.",
});

const sites = [
  {
    id: "reconnection",
    title: "Reconnection",
    environment: "dr07",
    opponent: "echo",
    difficulty: "Easy",
    introduction:
      "The first relay is drawing power from an emergency bus. Its operator is still answering an address retired twelve years ago.",
    conclusion:
      "Echo routes the first acknowledgement. Four isolated addresses answer with the same timestamp.",
    record: [
      "Acknowledgement 07",
      "The network did not go dark in sequence. Every isolation command carries the same timestamp and valid signatures from five facilities.",
    ],
    missions: [
      [
        "dead-carrier",
        "Dead Carrier",
        { power: [4, 3], hands: [[], []], roundSize: 4 },
        "Open the first exchange without modules. A Clear sent to your own grid gives you another turn.",
        "Echo · A return path and an outgoing route. Show me both.",
        "Echo · Return path verified. I will keep the line open.",
        [route(0, 1), route(1, 2)],
      ],
      [
        "inspection",
        "Inspection Window",
        {
          power: [5, 4],
          hands: [["Spyglass"], ["Inverter"]],
          roundSize: 5,
          refill: 1,
        },
        "Use the diagnostic lens to turn one uncertain route into a known one.",
        "Echo · The queue has a checksum. That is all I can see from here.",
        "Echo · Your inspection stayed inside the requested channel.",
        [use("Spyglass"), power(2)],
      ],
      [
        "fuse",
        "Fuse Test",
        {
          power: [5, 4],
          hands: [["Shield", "Repair Pack"], ["Jammer"]],
          roundSize: 4,
          refill: 0,
        },
        "Run the test with one kit. The cabinet is empty after this loadout.",
        "Echo · I found a shield in the returns bin. It still has a charge.",
        "Echo · The bus survived. The fuse tag says the shutdown was deliberate.",
        [use("Shield"), limit(2)],
      ],
      [
        "quiet-line",
        "Quiet Line",
        {
          power: [5, 4],
          hands: [[], []],
          roundSize: 6,
          refill: 0,
          pulseDistribution: "variable",
        },
        "Clear the channel without items. Recheck the public mix when the queue refills.",
        "Echo · I have disconnected the dispenser. Listen to the carrier itself.",
        "Echo · Four addresses answered. Their clocks agree to the millisecond.",
        [route(0, 2), power(2)],
      ],
    ],
  },
  {
    id: "containment",
    title: "Containment",
    environment: "reactor",
    opponent: "bastion",
    difficulty: "Medium",
    introduction:
      "The reactor is stable. Bastion has locked the exchange because the isolation order also cut off coolant telemetry.",
    conclusion:
      "Bastion opens the telemetry channel. The isolation order originated inside the network.",
    record: [
      "Containment order",
      "The order was signed locally. Its routing header marks the cryogenic archive as the only destination authorised to retain a copy.",
    ],
    missions: [
      [
        "reserve",
        "Reserve Supply",
        {
          power: [3, 5],
          max: 6,
          hands: [["Repair Pack", "Shield"], []],
          roundSize: 4,
          refill: 1,
        },
        "Begin below the rival grid. Take the reserve repair before pressing the attack.",
        "Bastion · Reserve power is for a safe return, operator.",
        "Bastion · Your grid remained within its operating limits.",
        [use("Repair Pack"), route(1, 3)],
      ],
      [
        "interlock",
        "Interlock",
        {
          power: [5, 5],
          hands: [["Jammer", "Shield"], ["Repair Pack"]],
          roundSize: 4,
          refill: 1,
        },
        "Pair the interlock with protection. Both modules can be activated on the same turn.",
        "Bastion · A transfer without an interlock is a procedural breach.",
        "Bastion · The interlock held. I have recorded the sequence.",
        [pair("Jammer", "Shield"), route(1, 2)],
      ],
      [
        "ration",
        "Ration Book",
        {
          power: [5, 5],
          hands: [["Repair Pack", "Inverter"], ["Shield"]],
          roundSize: 6,
          refill: 0,
        },
        "Keep the remaining kit in reserve. This circuit has no automatic refill.",
        "Bastion · Two tools. Account for what leaves the bench.",
        "Bastion · The inventory discrepancy predates either of us.",
        [use("Inverter"), limit(2)],
      ],
      [
        "bypass",
        "Coolant Bypass",
        {
          power: [5, 5],
          hands: [
            ["Discard", "Shield", "Steal"],
            ["Spyglass", "Jammer"],
          ],
          roundSize: 6,
          refill: 2,
        },
        "Keep enough power for telemetry while opening the alternate route.",
        "Bastion · Clear the bypass and I can read the upstream pressure again.",
        "Bastion · The pressure was never the reason for isolation.",
        [variety(2), power(2)],
      ],
    ],
  },
  {
    id: "frozen-intelligence",
    title: "Frozen Intelligence",
    environment: "cryogenic",
    opponent: "cipher",
    difficulty: "Medium",
    introduction:
      "The archive preserved one copy of the order. Cipher will release it only if the restored line can tell evidence from inference.",
    conclusion:
      "Cipher releases a damaged sequence. The last block came from the ocean floor.",
    record: [
      "Archive checksum",
      "The seal predates the isolation. A note from the abyssal relay reads: Disconnect accepted. Traffic still arriving from above.",
    ],
    missions: [
      [
        "checksum",
        "Checksum",
        {
          power: [5, 5],
          hands: [["Spyglass", "Discard"], ["Inverter"]],
          roundSize: 5,
          refill: 1,
          pulseDistribution: "variable",
        },
        "Inspect the current pulse and, if needed, remove it to inspect its replacement.",
        "Cipher · A count is evidence. A prediction is a different field.",
        "Cipher · Both records can be kept. Label which one you observed.",
        [use("Spyglass"), use("Discard")],
      ],
      [
        "counterphase",
        "Counterphase",
        {
          power: [5, 6],
          hands: [["Inverter", "Amplifier"], []],
          roundSize: 5,
          refill: 1,
        },
        "Try inversion before amplification. The inverter changes the next pulse without showing its type.",
        "Cipher · Order matters. Try writing the two commands in reverse and the console refuses.",
        "Cipher · The two instructions arrived in the correct order.",
        [pair("Inverter", "Amplifier"), route(1, 2)],
      ],
      [
        "blind-copy",
        "Blind Copy",
        {
          power: [6, 5],
          hands: [["Spyglass"], ["Discard", "Shield"]],
          roundSize: 7,
          refill: 1,
          pulseDistribution: "variable",
        },
        "Treat the public mix as a working estimate and conserve scans across longer queues.",
        "Cipher · The archive is complete except for a single superseded line.",
        "Cipher · Your copy passed. I am releasing the archived line.",
        [limit(4), use("Spyglass")],
      ],
      [
        "handover",
        "Handover",
        {
          power: [4, 6],
          max: 7,
          hands: [
            ["Steal", "Repair Pack"],
            ["Shield", "Spyglass"],
          ],
          roundSize: 6,
          refill: 2,
        },
        "Open with a transfer from the rival grid. Make time for the repair before the next long queue.",
        "Cipher · You may request one module. Its neighbours remain sealed.",
        "Cipher · The sealed fields stayed sealed. Take the routing header.",
        [use("Steal"), use("Repair Pack")],
      ],
    ],
  },
  {
    id: "beneath-the-signal",
    title: "Beneath the Signal",
    environment: "abyssal",
    opponent: "flux",
    difficulty: "Hard",
    introduction:
      "The abyssal receiver is hearing signals through a relay it physically disconnected. Flux kept the extra recordings.",
    conclusion:
      "Flux transmits the duplicate acknowledgement. It was sent from orbital before the network rules were changed.",
    record: [
      "Duplicate receipt",
      "There were two acknowledgements for every relay: one issued by its operator and one issued by orbital. The second claimed it had received the first before the first was sent.",
    ],
    missions: [
      [
        "backwash",
        "Backwash",
        {
          power: [5, 4],
          hands: [["Inverter"], []],
          roundSize: 5,
          refill: 0,
          pulseDistribution: "variable",
        },
        "You have one module and no refills. Find a useful moment for the inversion.",
        "Flux · Sometimes the safer answer is a change of destination.",
        "Flux · It came back inverted. This time that was your doing.",
        [use("Inverter"), route(1, 3)],
      ],
      [
        "pressure",
        "Pressure Margin",
        {
          power: [3, 5],
          max: 6,
          hands: [["Shield", "Repair Pack"], ["Discard"]],
          roundSize: 4,
          refill: 1,
          pulseDistribution: "variable",
        },
        "Recover a weak grid with a short queue and limited resupply.",
        "Flux · I rated your grid for three. You only need to leave one on.",
        "Flux · The margin held. That was closer than my first estimate.",
        [use("Shield"), use("Repair Pack")],
      ],
      [
        "dark-water",
        "Dark Water",
        {
          power: [6, 5],
          hands: [[], []],
          roundSize: 6,
          refill: 0,
          pulseDistribution: "variable",
          firstTurn: "two",
        },
        "The automated grid starts this blind exchange. Neither side receives any modules.",
        "Flux · I will go first. That is the only promise this line makes.",
        "Flux · All carrier, no accessories. I like it.",
        [route(0, 2), power(2)],
      ],
      [
        "second-echo",
        "Second Echo",
        {
          power: [5, 6],
          max: 7,
          hands: [
            ["Repair Pack", "Discard", "Jammer", "Shield"],
            ["Shield", "Amplifier"],
          ],
          roundSize: 7,
          refill: 2,
          pulseDistribution: "variable",
        },
        "Recover under sustained pressure. Rotate the tools you use before the next refill.",
        "Flux · I have two copies of the receipt. One arrived before we sent it.",
        "Flux · Take both. Ask orbital to explain the earlier one.",
        [variety(3), power(2)],
      ],
    ],
  },
  {
    id: "final-transmission",
    title: "Final Transmission",
    environment: "orbital",
    opponent: "apex",
    difficulty: "Hard",
    introduction:
      "Orbital shut down cross-site forwarding to contain a self-confirming network loop. Apex will reopen it only after each site has demonstrated independent control.",
    conclusion:
      "Apex accepts the five independent acknowledgements. The loop is isolated and traffic returns to the restored lines. A final unsigned acknowledgement remains in the archive.",
    record: [
      "Restoration receipt",
      "All five sites acknowledged in their own time. The forwarding loop is sealed. An unsigned acknowledgement arrived after the restored exchange. It has been retained for the next operator.",
    ],
    missions: [
      [
        "quorum",
        "Quorum",
        {
          power: [6, 6],
          hands: [
            ["Shield", "Repair Pack"],
            ["Inverter", "Spyglass"],
          ],
          roundSize: 6,
          refill: 1,
          firstTurn: "two",
        },
        "Accept the opening route from Apex and keep a reserve for recovery.",
        "Apex · An independent station must withstand a challenge it did not initiate.",
        "Apex · Independent control verified. Quorum entry accepted.",
        [use("Shield"), use("Repair Pack")],
      ],
      [
        "dry-run",
        "Dry Run",
        {
          power: [6, 6],
          hands: [
            ["Discard", "Amplifier", "Steal"],
            ["Jammer", "Shield"],
          ],
          roundSize: 7,
          refill: 1,
          pulseDistribution: "variable",
        },
        "Choose when to discard and when to commit the stronger route.",
        "Apex · Do not confuse a demonstration with a guarantee.",
        "Apex · Your recorded actions support the result.",
        [use("Discard"), use("Amplifier")],
      ],
      [
        "long-pass",
        "Long Pass",
        {
          power: [7, 7],
          max: 8,
          hands: [
            ["Spyglass", "Inverter", "Repair Pack"],
            ["Shield", "Discard"],
          ],
          roundSize: 8,
          refill: 3,
        },
        "Keep the long queue moving and vary your kit as refills arrive.",
        "Apex · Each refill is a new operating window. Budget accordingly.",
        "Apex · Your control remained consistent between windows.",
        [variety(3), power(2)],
      ],
      [
        "final-transmission",
        "Final Transmission",
        {
          power: [7, 7],
          max: 8,
          hands: [
            ["Jammer", "Shield", "Spyglass", "Inverter"],
            ["Amplifier", "Repair Pack", "Discard", "Shield"],
          ],
          roundSize: 8,
          refill: 2,
          pulseDistribution: "variable",
        },
        "Close the forwarding loop with your grid still online. Pair protection with control, and adapt once the next queue is drawn.",
        "Apex · I require five independent acknowledgements. Your grid will supply the final one.",
        "Apex · Fifth acknowledgement accepted. The relays may forward traffic.",
        [pair("Jammer", "Shield"), variety(4)],
      ],
    ],
  },
];

export const campaignTitle = "The Relay Restoration Protocol";
export const chapters = sites.map(({ missions, ...chapter }) => ({
  ...chapter,
  missions: missions.map(
    ([id, title, setup, briefing, opening, completion, objectives]) => {
      const {
        power,
        hands,
        max = Math.max(...power),
        roundSize,
        refill = 1,
        pulseDistribution = "balanced",
        firstTurn = "one",
        itemLimit = 3,
      } = setup;
      return {
        id,
        title,
        chapter: chapter.id,
        environment: chapter.environment,
        opponent: chapter.opponent,
        difficulty: chapter.difficulty,
        briefing,
        opening,
        completion,
        config: {
          max,
          roundSize,
          refill,
          pulseDistribution,
          firstTurn,
          itemLimit,
          startItems: hands[0].length,
        },
        initial: { power, hands },
        primary: "Win the match and keep your grid online.",
        objectives,
      };
    },
  ),
}));
export const missions = chapters.flatMap((chapter) => chapter.missions);
export const missionById = new Map(
  missions.map((mission) => [mission.id, mission]),
);
export const chapterById = new Map(
  chapters.map((chapter) => [chapter.id, chapter]),
);
