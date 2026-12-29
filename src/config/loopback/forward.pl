use strict; use warnings; use Socket; use Fcntl; use Errno qw(EAGAIN EINTR EINPROGRESS);
my $gateway = inet_aton($ENV{GATEWAY} || '10.0.0.3');
my $max = 65536;
$SIG{PIPE} = 'IGNORE';
my (%listen, %conn);
sub nonblock { fcntl($_[0], F_SETFL, fcntl($_[0], F_GETFL, 0) | O_NONBLOCK) }
for my $port (80, 443) {
	socket(my $s, PF_INET, SOCK_STREAM, 0) or die $!;
	setsockopt($s, SOL_SOCKET, SO_REUSEADDR, 1);
	bind($s, sockaddr_in($port, inet_aton('127.0.0.1'))) or die "port $port: $!";
	listen($s, 128) or die $!;
	nonblock($s);
	$listen{fileno $s} = [$s, $port];
}
sub drop { my $c = delete $conn{$_[0]} or return; my $p = delete $conn{$c->{peer}}; close $c->{sock}; close $p->{sock} if $p; }
while (1) {
	my ($r, $w) = ('', '');
	vec($r, $_, 1) = 1 for keys %listen;
	for my $fd (keys %conn) {
		my $c = $conn{$fd};
		vec($r, $fd, 1) = 1 if !$c->{eof} && length($conn{$c->{peer}}{buf}) < $max;
		vec($w, $fd, 1) = 1 if length $c->{buf};
	}
	next if select($r, $w, undef, undef) < 0;
	for my $fd (keys %conn) {
		my $c = $conn{$fd} or next;
		my $p = $conn{$c->{peer}};
		if (vec($w, $fd, 1)) {
			my $n = syswrite($c->{sock}, $c->{buf});
			if (defined $n) { substr($c->{buf}, 0, $n, '') }
			elsif ($! != EAGAIN && $! != EINTR) { drop($fd); next }
		}
		if (vec($r, $fd, 1)) {
			my $n = sysread($c->{sock}, $p->{buf}, $max, length $p->{buf});
			if (!defined $n) { if ($! != EAGAIN && $! != EINTR) { drop($fd); next } }
			elsif ($n == 0) { $c->{eof} = 1 }
		}
		for ([$c, $p], [$p, $c]) {
			my ($from, $to) = @$_;
			if ($from->{eof} && !$to->{shut} && !length $to->{buf}) { shutdown($to->{sock}, 1); $to->{shut} = 1 }
		}
		drop($fd) if $c->{shut} && $p->{shut};
	}
	for my $fd (keys %listen) {
		next unless vec($r, $fd, 1);
		accept(my $in, $listen{$fd}[0]) or next;
		nonblock($in);
		socket(my $out, PF_INET, SOCK_STREAM, 0) or next;
		nonblock($out);
		connect($out, sockaddr_in($listen{$fd}[1], $gateway)) or $! == EINPROGRESS or next;
		my ($i, $o) = (fileno $in, fileno $out);
		$conn{$i} = {sock => $in, peer => $o, buf => '', eof => 0, shut => 0};
		$conn{$o} = {sock => $out, peer => $i, buf => '', eof => 0, shut => 0};
	}
}
