# FairRank

[Open FairRank](https://sayamroychowdhury.github.io/fairrank-demo/) · [Study results](https://sayamroychowdhury.github.io/fairrank-demo/study.html) · [Detailed comparison](https://sayamroychowdhury.github.io/fairrank-demo/player/)

## Try FairRank

Open the guest app with no sign-in or music files. Pick up to three songs from a 24-song selection, switch between relevance and exposure-aware rankings, and adjust artist exploration. The top ten excludes your picks. The arrows show movement from similarity order. Lower exposure Gini means artists share the ranked positions more evenly. The preview uses trained LightGCN similarities and creates no listening history.

For playback, import authorised music from your device. Try several songs by different artists with a shared genre. Listen for 30 seconds or half a track, whichever comes first. Visit Home for recommendations. You can play the suggestions, like songs, make playlists, edit tags and adjust exploration in settings. Tracks with no shared metadata or model signal may have no suggestions.

The guest player runs in browser memory. Reloading clears music, playlists, tag edits and history. Audio stays on your device. The app uses a small table of trained similarities and metadata. The full offline experiment below evaluates a larger hybrid model.

## Study results

An interactive study of how artist exposure changes when a music recommender reorders a personalised shortlist. Select next-track prediction, discovery or cold start, choose the number of recommendations, then compare the relevance-only hybrid against FairRank, a round-robin allocation or a specific exposure penalty. Every selection displays a recorded evaluation.

## Experiment

- Start from the [Last.fm 1K listening dataset](https://zenodo.org/records/6090214) collected by Òscar Celma, Music Technology Group, Universitat Pompeu Fabra, using [Last.fm](https://www.last.fm/) data. Non-commercial research.
- Split by event time at the 70th and 85th percentiles. Reserve every tenth listener from training. Exclude the first 100 listener IDs from final test queries after a pilot. Fit histories, catalogue and graph only on training data. Apply training thresholds of 40 plays per listener and 20 per track.
- Train BPR and two-layer LightGCN with 64-dimensional embeddings. Select checkpoints by validation NDCG at 10. Combine their scores with popularity, item similarity, metadata, recency, artist preference and session transitions. The full study considers the top 300 items per channel and reorders an 80-track shortlist.
- FairRank penalises frequently exposed artists, rewards novelty and discourages repeating artists. It requires each promoted track to retain at least 70% of the best remaining item's score. Validation chooses the lowest Gini among settings retaining at least 97% of the hybrid's NDCG at 10. Zero baseline gain disables the adjustment.
- The [FairRec-inspired comparator](https://github.com/gourabkumarpatro/FairRec_www_2020) allocates tracks in rounds with a first-pass artist cap, then fills by relevance. No formal allocation guarantee is claimed.

## Interpreting the numbers

The test lists have 20 positions. The top 5 and top 10 are prefixes. Artist exposure sums 1/log₂(rank + 1) across lists. Gini includes training artists with zero exposure. Tail share measures exposure outside the most played fifth of artists. The full table shows means and sample standard deviations for seeds 42, 123 and 2026. All seeds share a single split. Results describe offline ranking, not changes in actual listening behaviour.

## Explore the trained model

[Compare 24 songs](https://sayamroychowdhury.github.io/fairrank-demo/player/#model) without providing files. Pick a reference song, set exploration to zero to see the closest tracks, then increase it to compare the top ten. Arrows show changes from the original cosine ranking. Gini covers the artists among the other 23 songs. The example uses a deliberately uneven selection of eight artists. The full experiment above uses a much larger catalogue.

The site includes 276 pairwise cosine similarities rounded to six decimals from the study's LightGCN item export. A score describes proximity in the learned listener–song graph. It does not measure acoustic similarity. The comparison leaves listening history untouched.

## Detailed player comparison

Open [the comparison player](player/) and choose a few authorised songs from multiple artists. A shared genre helps the player find related songs. Listen for 30 seconds or half the song, whichever comes first. Seeking ahead does not count. Compare the relevance order with the exposure-aware order, then change the exploration slider. Use the pencil to edit tags in memory.

This browser-only demonstration matches artist, album, genre and title features against a session profile. The player matches artist and title to the selection after Unicode, case and whitespace normalisation. Matching tags cannot identify a specific recording. When the candidate and at least one qualifying listen match, the player blends 60% LightGCN cosine with 40% metadata cosine. Other candidates use metadata alone.

For matched listens with weights w and pairwise cosine matrix K, the model component for candidate j is (Kw)ⱼ / √(wᵀKw). This gives the cosine with the weighted sum of unit vectors using only the published scores. Repeat plays contribute logarithmically and the latest qualifying listen gets extra weight. The slider adjusts a penalty for an artist already appearing higher in the list. A promoted song must retain at least 70% of the strongest remaining score. Gini covers artists in the candidate pool and is hidden when artist tags are missing.

Audio and tag edits stay in the tab. Refresh or clear the session to reset the player. This separate demonstration does not serve trained embeddings or reproduce the offline experiment.

## Run locally

Serve this directory with `python3 -m http.server 8080 --bind 127.0.0.1` and visit [localhost](http://127.0.0.1:8080/). The site includes the compiled guest interface in `app/`, the session code in `guest-session.js` and the prebuilt metadata parser. See the [app credits](app-notices.txt). To rebuild it with Node.js 22 or later, run `npm ci`, `npm run build` and `npm test`. See [third-party notices](player/NOTICES.txt). The study reads aggregate results from `results.json`. It does not include the private music player, raw histories, trained model files or recordings.
