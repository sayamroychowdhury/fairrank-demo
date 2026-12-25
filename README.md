# FairRank

[Open the results explorer](https://sayamroychowdhury.github.io/fairrank-demo/)

An interactive study of how artist exposure changes when a music recommender reorders a personalised shortlist. Select next-track prediction, discovery or cold start, choose the number of recommendations, then compare the relevance-only hybrid against FairRank, a round-robin allocation or a specific exposure penalty. Every selection displays a recorded evaluation.

## Experiment

- Start from the [Last.fm 1K listening dataset](https://zenodo.org/records/6090214) collected by Òscar Celma, Music Technology Group, Universitat Pompeu Fabra, using [Last.fm](https://www.last.fm/) data. Non-commercial research.
- Split by event time at the 70th and 85th percentiles. Reserve every tenth listener from training. Exclude the first 100 listener IDs from final test queries after a pilot. Fit histories, catalogue and graph only on training data. Apply training thresholds of 40 plays per listener and 20 per track.
- Train BPR and two-layer LightGCN with 64-dimensional embeddings. Select checkpoints by validation NDCG at 10. Combine their scores with popularity, item similarity, metadata, recency, artist preference and session transitions. The full study considers the top 300 items per channel and reorders an 80-track shortlist.
- FairRank penalises frequently exposed artists, rewards novelty and discourages repeating artists. It requires each promoted track to retain at least 70% of the best remaining item's score. Validation chooses the lowest Gini among settings retaining at least 97% of the hybrid's NDCG at 10. Zero baseline gain disables the adjustment.
- The [FairRec-inspired comparator](https://github.com/gourabkumarpatro/FairRec_www_2020) allocates tracks in rounds with a first-pass artist cap, then fills by relevance. No formal allocation guarantee is claimed.

## Interpreting the numbers

The test lists have 20 positions. The top 5 and top 10 are prefixes. Artist exposure sums 1/log₂(rank + 1) across lists. Gini includes training artists with zero exposure. Tail share measures exposure outside the most played fifth of artists. The full table shows means and sample standard deviations for seeds 42, 123 and 2026. All seeds share a single split. Results describe offline ranking, not changes in actual listening behaviour.

## Run locally

Serve this directory with `python3 -m http.server 8080 --bind 127.0.0.1` and visit [localhost](http://127.0.0.1:8080/). This static client has no build step. It reads aggregate results from `results.json`. It does not include the private music player, raw histories, trained model files or recordings.
