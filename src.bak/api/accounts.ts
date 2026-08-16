import { mastodonentities } from '@/interface'
import { patchApiUri } from '@/util'
import http from '@/api/http'

interface updateAccountFormData {
  // The name to display in the user's profile
  display_name?: string
  // A new biography for the user
  note?: string
  // An avatar for the user (encoded using multipart/form-data)
  avatar?: FormData
  // A header image for the user (encoded using multipart/form-data)
  header?: FormData
  // Manually approve followers?
  locked?: boolean
  // (2.4 or later) extra source attribute from verify_credentials
  source?: {
    privacy?: string
    sensitive?: boolean
    note?: string
    fields?: Array<any>
  }
}

async function fetchAccountById (id: string) {
  return http.get<mastodonentities.Account>(patchApiUri(`/api/v1/accounts/${id}`))
}

async function fetchAccountStatuses (id: string, params: {
  limit?: number
  max_id?: string
  since_id?: string
  pinned?: boolean
  exclude_replies?: boolean
  exclude_reblogs?: boolean
} = {}) {
  return http.get<mastodonentities.Status[]>(patchApiUri(`/api/v1/accounts/${id}/statuses`), { params })
}

async function fetchAccountFollowers (id: string, params: { limit?: number } = {}) {
  return http.get<mastodonentities.Account[]>(patchApiUri(`/api/v1/accounts/${id}/followers`), { params })
}

async function fetchAccountFollowing (id: string, params: { limit?: number } = {}) {
  return http.get<mastodonentities.Account[]>(patchApiUri(`/api/v1/accounts/${id}/following`), { params })
}

async function fetchAccountInfoById () {

}

async function fetchCurrentUserAccountInfo () {
  return http.get<mastodonentities.AuthenticatedAccount>(patchApiUri('/api/v1/accounts/verify_credentials'))
}

async function updateUserAccountInfo (formData: updateAccountFormData) {
  return http.patch<mastodonentities.AuthenticatedAccount>(patchApiUri('/api/v1/accounts/update_credentials'), formData)
}

async function fetchRelationships (idList: Array<string>) {
  return http.get(patchApiUri('/api/v1/accounts/relationships'), {
    params: {
      id: idList
    }
  })
}

async function followAccountById (id: string) {
  return http.post(patchApiUri(`/api/v1/accounts/${id}/follow`))
}

async function unFollowAccountById (id: string) {
  return http.post(patchApiUri(`/api/v1/accounts/${id}/unfollow`))
}

export {
  fetchAccountById,
  fetchAccountStatuses,
  fetchAccountFollowers,
  fetchAccountFollowing,
  fetchAccountInfoById,
  fetchCurrentUserAccountInfo,
  updateUserAccountInfo,
  fetchRelationships,
  followAccountById,
  unFollowAccountById
}
