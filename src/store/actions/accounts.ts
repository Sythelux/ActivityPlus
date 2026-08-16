import * as Api from '@/api'
import { mastodonentities } from "@/interface"
import { ActionTree } from '..'

const accounts: ActionTree = {
  async fetchProfileAccount ({ commit }, id: string) {
    try {
      const result = await Api.accounts.fetchAccountById(id)
      commit('updateProfileAccount', result.data)
      return result.data
    } catch (e) {
      throw e
    }
  },

  async fetchProfileStatuses ({ commit, state }, { id, isLoadMore = false, isFetchMore = false }: {
    id: string
    isLoadMore?: boolean
    isFetchMore?: boolean
  }) {
    try {
      let maxId, sinceId
      const currentStatuses = state.profileStatuses

      if (isLoadMore && currentStatuses.length > 0) {
        maxId = currentStatuses[currentStatuses.length - 1]
      } else if (isFetchMore && currentStatuses.length > 0) {
        sinceId = currentStatuses[0]
      }

      const result = await Api.accounts.fetchAccountStatuses(id, {
        limit: 40,
        max_id: maxId,
        since_id: sinceId
      })

      const newStatusMap: { [key: string]: mastodonentities.Status } = {}
      result.data.forEach(status => {
        newStatusMap[status.id] = status
      })

      commit('updateStatusMap', newStatusMap)

      const newStatusIdList = result.data.map(status => status.id)

      if (isLoadMore) {
        commit('pushProfileStatuses', newStatusIdList)
      } else if (isFetchMore) {
        commit('unshiftProfileStatuses', newStatusIdList)
      } else {
        commit('updateProfileStatuses', newStatusIdList)
      }

      return result
    } catch (e) {
      throw e
    }
  },

  async followAccountById ({ commit }, id: string) {
    try {
      const result = await Api.accounts.followAccountById(id)
      commit('updateRelationships', { [result.data.id]: result.data })
      return result.data
    } catch (e) {
      throw e
    }
  },

  async unFollowAccountById ({ commit }, id: string) {
    try {
      const result = await Api.accounts.unFollowAccountById(id)
      commit('updateRelationships', { [result.data.id]: result.data })
      return result.data
    } catch (e) {
      throw e
    }
  },

  async fetchPinnedStatuses ({ commit, state }, id: string) {
    try {
      const result = await Api.accounts.fetchAccountStatuses(id, {
        limit: 40,
        pinned: true
      })

      const newStatusMap: { [key: string]: mastodonentities.Status } = {}
      result.data.forEach(status => {
        newStatusMap[status.id] = status
      })

      commit('updateStatusMap', newStatusMap)

      const newStatusIdList = result.data.map(status => status.id)
      commit('updatePinnedStatuses', newStatusIdList)

      return result
    } catch (e) {
      throw e
    }
  }
}

export default accounts
