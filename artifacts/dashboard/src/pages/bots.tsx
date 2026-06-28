import { useState } from "react";
import { useListBots, useAddBot, useRemoveBot, useGetPairingCode, getListBotsQueryKey } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter, DialogClose } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Bot, Plus, Trash2, KeyRound, Loader2, Copy } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";

function PairingCodeDialog({ botId, open, onOpenChange }: { botId: string | null; open: boolean; onOpenChange: (open: boolean) => void }) {
  const { data, isLoading, error } = useGetPairingCode(botId || "", {
    query: {
      enabled: !!botId && open,
      retry: false
    }
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Pairing Code</DialogTitle>
          <DialogDescription>
            Enter this code in WhatsApp on your primary phone to link this bot.
          </DialogDescription>
        </DialogHeader>
        <div className="flex items-center justify-center py-8">
          {isLoading ? (
            <div className="flex flex-col items-center gap-4 text-muted-foreground">
              <Loader2 className="h-8 w-8 animate-spin" />
              <p>Generating pairing code...</p>
            </div>
          ) : error ? (
            <div className="text-destructive font-medium text-center">
              Failed to generate pairing code. Please make sure the bot is running and try again.
            </div>
          ) : data?.pairingCode ? (
            <div className="flex flex-col items-center gap-4">
              <div className="text-4xl font-mono tracking-widest font-bold bg-muted px-6 py-4 rounded-lg select-all">
                {data.pairingCode}
              </div>
              <p className="text-sm text-muted-foreground">This code expires soon.</p>
            </div>
          ) : (
            <div className="text-muted-foreground text-center">
              No code available right now.
            </div>
          )}
        </div>
        <DialogFooter className="sm:justify-start">
          <DialogClose asChild>
            <Button type="button" variant="secondary">
              Close
            </Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function BotsPage() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { data: bots, isLoading } = useListBots({ query: { refetchInterval: 10000 } });
  const addBot = useAddBot();
  const removeBot = useRemoveBot();

  const [newBotNomor, setNewBotNomor] = useState("");
  const [pairingBotId, setPairingBotId] = useState<string | null>(null);

  const handleAddBot = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBotNomor) return;

    // Optional basic validation to prepend 628 if they only typed 08 or 8
    let cleanNomor = newBotNomor.replace(/\D/g, "");
    if (cleanNomor.startsWith("08")) cleanNomor = "62" + cleanNomor.substring(1);
    else if (cleanNomor.startsWith("8")) cleanNomor = "62" + cleanNomor;

    addBot.mutate(
      { data: { nomor: cleanNomor } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListBotsQueryKey() });
          setNewBotNomor("");
          toast({ title: "Bot added successfully" });
        },
        onError: (err) => {
          toast({ title: "Failed to add bot", description: err?.error || "Unknown error", variant: "destructive" });
        }
      }
    );
  };

  const handleRemoveBot = (id: string) => {
    removeBot.mutate(
      { botId: id },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListBotsQueryKey() });
          toast({ title: "Bot removed" });
        },
        onError: (err) => {
          toast({ title: "Failed to remove bot", description: err?.error || "Unknown error", variant: "destructive" });
        }
      }
    );
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "connected":
        return <Badge variant="default" className="bg-primary/20 text-primary hover:bg-primary/30 border-0">Connected</Badge>;
      case "connecting":
        return <Badge variant="secondary" className="bg-yellow-500/20 text-yellow-700 dark:text-yellow-400 hover:bg-yellow-500/30 border-0">Connecting...</Badge>;
      case "waiting_pairing":
        return <Badge variant="outline" className="bg-blue-500/20 text-blue-700 dark:text-blue-400 hover:bg-blue-500/30 border-0">Needs Pairing</Badge>;
      case "disconnected":
      default:
        return <Badge variant="destructive" className="bg-destructive/20 text-destructive hover:bg-destructive/30 border-0">Disconnected</Badge>;
    }
  };

  return (
    <div className="space-y-6">
      <PairingCodeDialog 
        botId={pairingBotId} 
        open={!!pairingBotId} 
        onOpenChange={(open) => !open && setPairingBotId(null)} 
      />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Bots Management</h1>
          <p className="text-muted-foreground">Manage your WhatsApp bot instances and connections.</p>
        </div>
        
        <Card className="w-full sm:w-auto shrink-0 shadow-none border-dashed bg-muted/30">
          <CardContent className="p-3 flex items-center gap-3">
            <form onSubmit={handleAddBot} className="flex gap-2 items-center w-full">
              <Input
                placeholder="628xxx..."
                value={newBotNomor}
                onChange={(e) => setNewBotNomor(e.target.value)}
                className="w-full sm:w-48 h-9"
              />
              <Button type="submit" size="sm" disabled={addBot.isPending || !newBotNomor}>
                {addBot.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4 mr-1" />}
                Add Bot
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Instances</CardTitle>
          <CardDescription>A list of all your provisioned bot numbers.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Number</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Groups</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center py-8 text-muted-foreground">Loading bots...</TableCell>
                  </TableRow>
                ) : !bots || bots.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center py-8 text-muted-foreground">
                      No bots configured yet. Add one above.
                    </TableCell>
                  </TableRow>
                ) : (
                  bots.map((bot) => (
                    <TableRow key={bot.id}>
                      <TableCell className="font-medium font-mono text-sm">{bot.nomor}</TableCell>
                      <TableCell>{getStatusBadge(bot.status)}</TableCell>
                      <TableCell className="text-right text-muted-foreground">{bot.groupCount}</TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setPairingBotId(bot.id)}
                            disabled={bot.status === "connected"}
                          >
                            <KeyRound className="h-4 w-4 mr-2" />
                            Pairing Code
                          </Button>
                          
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-destructive hover:bg-destructive/10">
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>Delete Bot {bot.nomor}?</AlertDialogTitle>
                                <AlertDialogDescription>
                                  This will permanently remove the bot instance and disconnect it from all groups. This action cannot be undone.
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>Cancel</AlertDialogCancel>
                                <AlertDialogAction
                                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                  onClick={() => handleRemoveBot(bot.id)}
                                >
                                  Delete
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        </div>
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
