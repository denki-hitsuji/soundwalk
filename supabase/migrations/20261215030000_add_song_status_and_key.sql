alter table public.act_songs
  add column status text not null default 'ready'
    constraint act_songs_status_check check (status in ('ready', 'practicing', 'shelved')),
  add column song_key text
    constraint act_songs_song_key_len check (song_key is null or char_length(song_key) <= 20);
