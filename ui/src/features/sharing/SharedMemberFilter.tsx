import * as Popover from "@radix-ui/react-popover";
import { Check, ChevronDown, UsersRound } from "lucide-react";
import { useMemo, useState } from "react";
import { NodiUserAvatar } from "../../NodiUserAvatar";
import { Button } from "../../components/ui/button";
import { SearchInput } from "../../components/ui/input";
import type { NodiUser } from "../../sharing-store";
import { useDebouncedSearch } from "../search/useDebouncedSearch";

type SharedMemberFilterProps = {
  members: NodiUser[];
  selected?: NodiUser;
  onChange: (id?: string) => void;
};

export function SharedMemberFilter({
  members,
  selected,
  onChange,
}: SharedMemberFilterProps) {
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const showSearch = members.length > 7;
  const { search: settledQuery, pending } = useDebouncedSearch(
    showSearch ? search : "",
  );
  const query = settledQuery.trim().toLocaleLowerCase();
  const results = useMemo(
    () =>
      !query
        ? members
        : members.filter((user) =>
            [user.name, user.email].some((value) =>
              value.toLocaleLowerCase().includes(query),
            ),
          ),
    [members, query],
  );
  function changeOpen(value: boolean) {
    setOpen(value);
    if (!value) setSearch("");
  }
  function select(id?: string) {
    onChange(id);
    changeOpen(false);
  }

  return (
    <Popover.Root open={open} onOpenChange={changeOpen}>
      <Popover.Trigger asChild>
        <Button
          variant="ghost"
          className="sharing-person-trigger"
          aria-label={selected ? `멤버 필터, ${selected.name}` : "멤버 필터"}
          data-active={Boolean(selected)}
        >
          {selected ? (
            <NodiUserAvatar user={selected} />
          ) : (
            <UsersRound size={16} aria-hidden="true" />
          )}
          <span>{selected ? selected.name : "멤버"}</span>
          <ChevronDown
            className="ui-select-icon"
            size={13}
            aria-hidden="true"
          />
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          className="sharing-person-picker"
          align="end"
          sideOffset={5}
          collisionPadding={12}
          aria-label="멤버 필터"
        >
          {showSearch && (
            <SearchInput
              label="공유 멤버 검색"
              placeholder="이름 또는 이메일 검색"
              value={search}
              onValueChange={setSearch}
            />
          )}
          <div inert={pending} aria-busy={pending}>
            {!query && (
              <button
                type="button"
                aria-pressed={!selected}
                onClick={() => select()}
              >
                <UsersRound size={17} aria-hidden="true" />
                전체 멤버
                {!selected && <Check size={15} aria-hidden="true" />}
              </button>
            )}
            {results.map((user) => (
              <button
                type="button"
                key={user.id}
                aria-pressed={user.id === selected?.id}
                onClick={() => select(user.id)}
              >
                <NodiUserAvatar user={user} />
                <span title={user.email}>
                  {user.name}
                  <small>{user.email}</small>
                </span>
                {user.id === selected?.id && (
                  <Check size={15} aria-hidden="true" />
                )}
              </button>
            ))}
            {!results.length && <p role="status">일치하는 멤버가 없어요</p>}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
