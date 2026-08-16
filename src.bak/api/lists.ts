import { patchApiUri } from '@/util'
import http from '@/api/http'
import { mastodonentities } from '@/interface'

async function getLists(): Promise<mastodonentities.List[]> {
  return http.get(patchApiUri('/api/v1/lists'))
}

async function getList(listId: string): Promise<mastodonentities.List> {
  return http.get(patchApiUri(`/api/v1/lists/${listId}`))
}

async function createList(title: string, repliesPolicy?: 'none' | 'list' | 'following'): Promise<mastodonentities.List> {
  return http.post(patchApiUri('/api/v1/lists'), {
    title,
    ...(repliesPolicy && { replies_policy: repliesPolicy })
  })
}

async function updateList(listId: string, title: string, repliesPolicy?: 'none' | 'list' | 'following'): Promise<mastodonentities.List> {
  return http.put(patchApiUri(`/api/v1/lists/${listId}`), {
    title,
    ...(repliesPolicy && { replies_policy: repliesPolicy })
  })
}

async function deleteList(listId: string): Promise<void> {
  return http.delete(patchApiUri(`/api/v1/lists/${listId}`))
}

async function getListAccounts(listId: string): Promise<mastodonentities.Account[]> {
  return http.get(patchApiUri(`/api/v1/lists/${listId}/accounts`))
}

async function addAccountToList(listId: string, accountIds: string[]): Promise<void> {
  return http.post(patchApiUri(`/api/v1/lists/${listId}/accounts`), {
    account_ids: accountIds
  })
}

async function removeAccountFromList(listId: string, accountId: string): Promise<void> {
  return http.delete(patchApiUri(`/api/v1/lists/${listId}/accounts`), {
    data: { account_ids: [accountId] }
  })
}

async function removeAccountsFromList(listId: string, accountIds: string[]): Promise<void> {
  return http.delete(patchApiUri(`/api/v1/lists/${listId}/accounts`), {
    data: { account_ids: accountIds }
  })
}

export {
  getLists,
  getList,
  createList,
  updateList,
  deleteList,
  getListAccounts,
  addAccountToList,
  removeAccountFromList,
  removeAccountsFromList
}
