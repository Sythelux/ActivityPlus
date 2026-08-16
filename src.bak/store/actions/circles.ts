import { mastodonentities } from "@/interface"
import { ActionTree } from ".."
import * as Api from '@/api'
import store from "@/store"

const actions: ActionTree = {
  async fetchCircles({ commit }) {
    try {
      if (!store.state.OAuthInfo.accessToken) {
        return
      }
      const result = await Api.lists.getLists()
      commit('updateCircles', result.data)
    } catch (e: any) {
      if (e.response?.status !== 404) {
        console.error('Failed to fetch circles:', e)
      }
    }
  },

  async createCircle({ commit }, { title, repliesPolicy }: { title: string, repliesPolicy?: 'none' | 'list' | 'following' }) {
    try {
      const result = await Api.lists.createList(title, repliesPolicy)
      commit('addCircle', result.data)
      return result.data
    } catch (e) {
      console.error('Failed to create circle:', e)
      throw e
    }
  },

  async updateCircle({ commit }, { circleId, title, repliesPolicy }: { circleId: string, title: string, repliesPolicy?: 'none' | 'list' | 'following' }) {
    try {
      const result = await Api.lists.updateList(circleId, title, repliesPolicy)
      commit('updateCircle', result.data)
      return result.data
    } catch (e) {
      console.error('Failed to update circle:', e)
      throw e
    }
  },

  async deleteCircle({ commit }, circleId: string) {
    try {
      await Api.lists.deleteList(circleId)
      commit('removeCircle', circleId)
    } catch (e) {
      console.error('Failed to delete circle:', e)
      throw e
    }
  },

  async fetchCircleAccounts({ commit }, circleId: string) {
    try {
      const result = await Api.lists.getListAccounts(circleId)
      commit('updateCircleAccounts', { listId: circleId, accounts: result.data })
    } catch (e: any) {
      if (e.response?.status !== 404) {
        console.error('Failed to fetch circle accounts:', e)
      }
    }
  },

  async addAccountToCircle({ commit }, { circleId, accountId }: { circleId: string, accountId: string }) {
    try {
      await Api.lists.addAccountToList(circleId, [accountId])
      const accountsResult = await Api.lists.getListAccounts(circleId)
      commit('updateCircleAccounts', { listId: circleId, accounts: accountsResult.data })
    } catch (e) {
      console.error('Failed to add account to circle:', e)
      throw e
    }
  },

  async removeAccountFromCircle({ commit }, { circleId, accountId }: { circleId: string, accountId: string }) {
    try {
      await Api.lists.removeAccountFromList(circleId, accountId)
      commit('removeAccountFromCircle', { listId: circleId, accountId })
    } catch (e) {
      console.error('Failed to remove account from circle:', e)
      throw e
    }
  },

  async addAccountsToCircle({ commit }, { circleId, accountIds }: { circleId: string, accountIds: string[] }) {
    try {
      await Api.lists.addAccountToList(circleId, accountIds)
      const accountsResult = await Api.lists.getListAccounts(circleId)
      commit('updateCircleAccounts', { listId: circleId, accounts: accountsResult.data })
    } catch (e) {
      console.error('Failed to add accounts to circle:', e)
      throw e
    }
  },

  async removeAccountsFromCircle({ commit }, { circleId, accountIds }: { circleId: string, accountIds: string[] }) {
    try {
      await Api.lists.removeAccountsFromList(circleId, accountIds)
      const accountsResult = await Api.lists.getListAccounts(circleId)
      commit('updateCircleAccounts', { listId: circleId, accounts: accountsResult.data })
    } catch (e) {
      console.error('Failed to remove accounts from circle:', e)
      throw e
    }
  }
}

export default actions
