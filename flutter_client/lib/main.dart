import 'package:flutter/material.dart';
import 'services/supabase_service.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await SupabaseService.initialize();
  runApp(const TeamFlowApp());
}

class TeamFlowApp extends StatelessWidget {
  const TeamFlowApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'TeamFlow AI',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        colorScheme: ColorScheme.fromSeed(
          seedColor: const Color(0xFF2563EB),
          primary: const Color(0xFF0B132B),
          secondary: const Color(0xFF2563EB),
        ),
        scaffoldBackgroundColor: const Color(0xFFF8FAFC),
        useMaterial3: true,
      ),
      home: StreamBuilder(
        stream: SupabaseService.instance.client.auth.onAuthStateChange,
        builder: (context, snapshot) {
          final session = SupabaseService.instance.client.auth.currentSession;
          if (session == null) {
            return const Scaffold(
              body: Center(child: Text('Sign in via Supabase Auth')),
            );
          }
          return const Scaffold(
            body: Center(child: Text('Connected to TeamFlow AI Backend')),
          );
        },
      ),
    );
  }
}
