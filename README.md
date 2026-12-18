# Dead Relay

[Play on GitHub Pages](https://mgee-dev.github.io/dead-relay-play/)

Choose Singleplayer for a computer opponent, or Pass & Play for two people sharing one screen. Pass the device when prompted and tap Show my turn. Use How to Play to see the item guide.

For Online 1v1, choose Host game, set the rules and select Create room. Share the eight-character code privately. On a second device choose Online 1v1, enter the code and select Join game. The host can start a rematch after the game ends. Keep both tabs open and awake. Leaving or refreshing closes the room.

The host browser runs the game and holds both hands and the pulse order. Only the guest's view is sent to the second browser. Play with a trusted friend because direct connections can reveal network addresses and the host controls the match. No account is required. Settings and recent starting hands stay in local browser storage.

Online play uses the bundled PeerJS 1.5.5 client (MIT, see peerjs/LICENSE), PeerJS Cloud for signalling and Google STUN for connection discovery. No TURN relay is configured. On networks that block direct WebRTC connections, try another network or Pass & Play. Local modes do not open a PeerJS connection.

GitHub Pages serves the root of main. No build step is needed. For local development serve the repository root with any static HTTP server. Three.js is bundled under the MIT licence in three/LICENSE.
