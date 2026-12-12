# Pioneer Battle Box integration

This fork is being customized into a dedicated application mode for the user's 20-deck Pioneer Battle Box. It must not rely on Moxgate or any external match launcher.

## Boundaries

- The Battle Box mode owns deck selection, imported deck identity, match organization, and Battle Box statistics.
- The existing in-app Phase engine owns the actual Magic rules, legal actions, priority, stack, combat, card execution, and AI decisions.
- The React client owns the custom Battle Box user experience and match-history presentation.
- Deck data in `client/src/data/pioneerBattleBoxLists.txt` is the preserved baseline input. Test variants must be versioned separately and never silently replace the baseline.

## Baseline

- Twenty Pioneer decks; each list is 60 cards plus 15 sideboard cards.
- 190 unique unordered pairings.
- Data source: the saved `Pioneer_Battle_Box_20_Optimized_Lists_v1_1.zip` archive.
- Counts have been independently parsed and validated. This does not certify that every card is implemented by the engine or that current format legality and Oracle text are correct.

## Current implementation phase

1. Preserve and validate the twenty baseline lists.
2. Add a first-party Battle Box launcher route inside the existing client.
3. Import the selected lists into the app's saved-deck catalog and assign one as the AI seat's fixed deck.
4. Start the existing in-app Pioneer AI game.
5. Add match-record capture and best-of-three sideboarding after the game event/result boundary is verified.

The app must clearly mark unsupported or unverified cards. It must never substitute cards or report a game as a valid Battle Box result if the engine did not execute the actual submitted list.
