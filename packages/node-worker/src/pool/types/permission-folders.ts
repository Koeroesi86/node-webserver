export interface PermissionFolders {
  /** the folders a process may read, `*` for everything */
  read: string[] | '*';
  /** the folders a process may write to, which it needs no read access to as well: that is for `read` to say */
  write: string[];
}
