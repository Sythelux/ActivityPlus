import { mastodonentities } from '@/interface'
import { MutationTree } from ".."

const circlesMutations: MutationTree = {
  updateCircles(state, circles: mastodonentities.List[]) {
    state.circles = circles
  },

  addCircle(state, circle: mastodonentities.List) {
    state.circles.push(circle)
  },

  updateCircle(state, updatedCircle: mastodonentities.List) {
    const index = state.circles.findIndex(c => c.id === updatedCircle.id)
    if (index !== -1) {
      state.circles[index] = updatedCircle
    }
  },

  removeCircle(state, circleId: string) {
    state.circles = state.circles.filter(c => c.id !== circleId)
    delete state.circleAccounts[circleId]
  },

  updateCircleAccounts(state, { listId, accounts }: { listId: string, accounts: mastodonentities.Account[] }) {
    state.circleAccounts[listId] = accounts
  },

  addAccountToCircle(state, { listId, account }: { listId: string, account: mastodonentities.Account }) {
    if (!state.circleAccounts[listId]) {
      state.circleAccounts[listId] = []
    }
    if (!state.circleAccounts[listId].find(a => a.id === account.id)) {
      state.circleAccounts[listId].push(account)
    }
  },

  removeAccountFromCircle(state, { listId, accountId }: { listId: string, accountId: string }) {
    if (state.circleAccounts[listId]) {
      state.circleAccounts[listId] = state.circleAccounts[listId].filter(a => a.id !== accountId)
    }
  }
}

export default circlesMutations
