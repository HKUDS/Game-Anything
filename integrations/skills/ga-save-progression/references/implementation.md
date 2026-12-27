# A resumable reward transaction

Saving a balance before saving its claim marker invites duplicates after interruption. Recording the marker first can lose the reward. For one browser tab, store a complete new snapshot in a single write. Treat repeated grants as the same operation.

```js
function grant(state, id, amount, storage) {
  if (state.claims.includes(id)) return state;
  if (!Number.isSafeInteger(amount) || amount < 0) throw Error('bad grant');
  const balance = state.balance + amount;
  if (!Number.isSafeInteger(balance)) throw Error('balance overflow');
  const next = {...state, balance, claims:[...state.claims, id]};
  storage.setItem('campaign', JSON.stringify(next));
  return next;
}
```

Use a stable milestone ID that includes the run for repeatable challenges. Catch write errors at the caller and leave a retryable claim. This example does not coordinate multiple tabs. Where multiple writers are possible, transact on the latest stored record or use an authoritative owner.

Load an old save containing a renamed item. Migrate by ID, validate the entire result, and preserve the original until the new version loads. Test before and after the award, interrupted migration, quota denial and a future schema. Compare the next action, not just the displayed balance.
