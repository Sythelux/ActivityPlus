import Vue from 'vue'
import { mastodonentities } from '@/interface'
import { formatAccountDisplayName } from '@/util'
import { MutationTree } from ".."

const accountsMutations: MutationTree = {
  updateProfileAccount (state, account: mastodonentities.Account) {
    if (account) {
      account.display_name = formatAccountDisplayName(account)
      state.profileAccount = account
    }
  },

  updateProfileStatuses (state, statusIdList: string[]) {
    state.profileStatuses = statusIdList
  },

  pushProfileStatuses (state, statusIdList: string[]) {
    state.profileStatuses = [...state.profileStatuses, ...statusIdList]
  },

  unshiftProfileStatuses (state, statusIdList: string[]) {
    state.profileStatuses = [...statusIdList, ...state.profileStatuses]
  },

  updatePinnedStatuses (state, statusIdList: string[]) {
    state.pinnedStatuses = statusIdList
  }
}

export default accountsMutations
