import { useState } from "react";
import { useGetDashboardStats, useListGroups, useSetGroupPrice, getListGroupsQueryKey } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Bot, Users, MessagesSquare, Activity, Check } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { formatRp } from "@/lib/utils";

function StatCard({ title, value, icon: Icon, valueClass = "", subtitle = "" }: { title: string; value: string | number; icon: any; valueClass?: string; subtitle?: string }) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium">{title}</CardTitle>
        <Icon className="h-4 w-4 text-muted-foreground" />
      </CardHeader>
      <CardContent>
        <div className={`text-2xl font-bold ${valueClass}`}>{value}</div>
        {subtitle && <p className="text-xs text-muted-foreground mt-1">{subtitle}</p>}
      </CardContent>
    </Card>
  );
}

export default function DashboardPage() {
  const queryClient = useQueryClient();
  const { data: stats, isLoading: statsLoading } = useGetDashboardStats({ query: { refetchInterval: 10000 } });
  const { data: groups, isLoading: groupsLoading } = useListGroups({ query: { refetchInterval: 10000 } });
  const setPrice = useSetGroupPrice();

  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [editPrice, setEditPrice] = useState<string>("");

  const handleSavePrice = (groupId: string) => {
    const price = parseInt(editPrice.replace(/\D/g, ""), 10);
    if (!isNaN(price)) {
      setPrice.mutate(
        { groupId, data: { totalPrice: price } },
        {
          onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: getListGroupsQueryKey() });
            setEditingGroupId(null);
          },
        }
      );
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Overview</h1>
        <p className="text-muted-foreground">Real-time status of your patungan operations.</p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Connected Bots"
          value={statsLoading ? "-" : stats?.connectedBots || 0}
          icon={Activity}
          valueClass="text-primary"
          subtitle={stats ? `out of ${stats.totalBots} total bots` : ""}
        />
        <StatCard title="Total Bots" value={statsLoading ? "-" : stats?.totalBots || 0} icon={Bot} />
        <StatCard title="Active Groups" value={statsLoading ? "-" : stats?.totalGroups || 0} icon={MessagesSquare} />
        <StatCard title="Total Members" value={statsLoading ? "-" : stats?.totalMembers || 0} icon={Users} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Monitored Groups</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Group Name</TableHead>
                  <TableHead>Bot Number</TableHead>
                  <TableHead className="text-right">Members</TableHead>
                  <TableHead className="text-right">Total Price</TableHead>
                  <TableHead className="text-right">Per Person</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {groupsLoading ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center py-8 text-muted-foreground">Loading groups...</TableCell>
                  </TableRow>
                ) : !groups || groups.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center py-8 text-muted-foreground">No groups found.</TableCell>
                  </TableRow>
                ) : (
                  groups.map((group) => (
                    <TableRow key={group.id}>
                      <TableCell className="font-medium">{group.name}</TableCell>
                      <TableCell className="text-muted-foreground">{group.botNomor}</TableCell>
                      <TableCell className="text-right">{group.memberCount}</TableCell>
                      <TableCell className="text-right">
                        {editingGroupId === group.id ? (
                          <div className="flex items-center justify-end gap-2">
                            <Input
                              className="w-32 text-right h-8"
                              value={editPrice}
                              onChange={(e) => setEditPrice(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") handleSavePrice(group.id);
                                if (e.key === "Escape") setEditingGroupId(null);
                              }}
                              autoFocus
                            />
                            <Button size="icon" variant="ghost" className="h-8 w-8 text-primary" onClick={() => handleSavePrice(group.id)}>
                              <Check className="h-4 w-4" />
                            </Button>
                          </div>
                        ) : (
                          <div
                            className="cursor-pointer hover:text-primary transition-colors border-b border-transparent hover:border-primary border-dashed inline-block"
                            onClick={() => {
                              setEditingGroupId(group.id);
                              setEditPrice(group.totalPrice.toString());
                            }}
                          >
                            {formatRp(group.totalPrice)}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-right font-medium text-primary">
                        {formatRp(group.pricePerPerson)}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
